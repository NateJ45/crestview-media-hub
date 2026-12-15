// The order of service email (docs/SERVICE-PAGE-PLAN.md section 4 "The send", slice 9).
//
// Sends ONLY what a leader's press of "Send" stored (`service_order_sends`, order-sends.ts): the
// pull reads those rows and emails exactly the people the leader reviewed. Nothing here makes a
// row, so nothing is ever sent on a schedule, on share or by itself. Each email goes through
// `sendToMember` (kind `order`, setting `order`, essential): the person's "off", a leader's hold
// and a complaint still stop it, a child's guardian gets it instead, and test mode (MAIL_TEST_TO)
// sends every one of them to the test address only and claims them apart (`order-test`). At most
// BATCH a pull; the row is finished when nobody is left. No sender, or MAIL_ORDER "off": nothing
// is sent and the row waits.
//
// The email carries the whole order in its body (start, title and key, who leads, length, each
// team's note), the sender's own line, and one button, "Print version" (/go/order/<token>). Only
// what was typed into the order: never the file's words, never lyrics, never cues.
import { serviceName } from '#lib/catalog.js';
import { minutesOf } from '#lib/service-order-edit.js';
import { sentRows, totalLine } from '#lib/order-send.js';
import { SPECIAL_SERVICE, type ServiceItem } from '#lib/service-order.js';
import { serviceTime, withAmPm, type ServiceName } from '#lib/team.js';
import { addDays, getMeta, getService } from './db.js';
import { button, fineprint, monthDay, orderRows, quote, type MailBlock } from './email-kit.js';
import type { MailDeps } from './mail.js';
import {
	kindOnUnlessOff,
	sendToMember,
	startRun,
	WORSHIP_FROM_NAME,
	type Links,
	type MemberMailEnv,
	type Run
} from './member-mail.js';
import { signOrderToken, PRINT_DAYS } from './order-link.js';
import {
	BATCH,
	finishOrderSend,
	orderPeopleRules,
	pendingOrderSends,
	startOrderSend,
	type OrderSend
} from './order-sends.js';
import { memberEmail } from './sunday-mail.js';
import { readControls } from './email-controls.js';

export type OrderMailEnv = MemberMailEnv & { MAIL_ORDER?: string };

/** On with a sender unless MAIL_ORDER is exactly "off" (the master off): a leader's press is the switch. */
export const orderMailOn = (env: OrderMailEnv): boolean => kindOnUnlessOff(env, env.MAIL_ORDER);

/**
 * What the editor and the review sheet say about email: on only with a sender, MAIL_ORDER not
 * "off" and the leaders' switch for this email on (Email controls); test mode when MAIL_TEST_TO
 * is set (every email then goes to the test address only). Never throws: unsure reads as off.
 */
export async function orderMailState(
	db: D1Database,
	env: OrderMailEnv
): Promise<{ on: boolean; test: boolean }> {
	const test = !!env.MAIL_TEST_TO?.trim();
	if (!orderMailOn(env)) return { on: false, test };
	try {
		return { on: (await readControls(db)).order.enabled, test };
	} catch {
		return { on: false, test };
	}
}

/** What the email is about, read from the rota row: the service's name, date and start time. */
export interface OrderAbout {
	/** "Contemporary", or the special's own name. */
	title: string;
	/** yyyy-MM-dd */
	date: string;
	/** "11:00 am", or null for a special with no time. */
	time: string | null;
}

export async function aboutOf(
	db: D1Database,
	serviceId: string,
	service: string
): Promise<OrderAbout | null> {
	const [row, meta] = await Promise.all([getService(db, serviceId), getMeta(db)]);
	if (!row) return null;
	const date = row.date.slice(0, 10);
	if (service === SPECIAL_SERVICE)
		return { title: row.note || 'Special service', date, time: null };
	const t = serviceTime(meta?.setup ?? null, service as ServiceName, date, false);
	return { title: serviceName(service), date, time: t ? withAmPm(t) : null };
}

export const orderSubject = (a: OrderAbout) => `Order of service: ${a.title}, ${monthDay(a.date)}`;

/** The blocks of the email's body. Pure: the preview, the sample and the pull share it. */
export function orderBlocks(i: {
	about: OrderAbout;
	items: readonly ServiceItem[];
	note: string;
	senderFirst: string;
	printHref: string | null;
}): MailBlock[] {
	const startAt = minutesOf(i.about.time);
	const rows = sentRows(i.items, startAt);
	const blocks: MailBlock[] = [];
	if (i.note.trim()) blocks.push(quote(`From ${i.senderFirst || 'the worship leader'}`, i.note));
	blocks.push(orderRows(rows, totalLine(i.items, startAt)));
	if (i.printHref) blocks.push(button('Print version', i.printHref));
	blocks.push(
		fineprint(
			'Changes after this email show in the hub. If the order changes, a leader may send an update.'
		)
	);
	return blocks;
}

/** The whole email for one reader (or the preview, with placeholder links). */
export function orderEmail(i: {
	about: OrderAbout;
	items: readonly ServiceItem[];
	note: string;
	senderFirst: string;
	printHref: string | null;
	links: Links;
}) {
	const when = `${monthDay(i.about.date)}${i.about.time ? `, ${i.about.time}` : ''}`;
	return memberEmail({
		subject: orderSubject(i.about),
		preheader: `The order for ${i.about.title}, ${when}.`,
		label: 'Order of service',
		heading: `${i.about.title}, ${when}`,
		blocks: orderBlocks(i),
		why: 'You got this because a worship leader sent this order to the people on that service, the pastors and the leaders. You can turn these emails off in your email settings.',
		links: i.links
	});
}

/** The print page's address for one send, or null without LINK_SECRET. */
export async function printHref(
	env: { LINK_SECRET?: string },
	origin: string,
	sendId: string
): Promise<string | null> {
	if (!env.LINK_SECRET) return null;
	return `${origin}/go/order/${await signOrderToken(env.LINK_SECRET, sendId)}`;
}

/** The last day the print page still opens: PRINT_DAYS after the service. */
export const printUntil = (date: string) => addDays(date, PRINT_DAYS);

const first = (name: string) => name.trim().split(/\s+/)[0] ?? '';

/** Emails one send's people, at most `left` of them. Returns how many went and whether it is done. */
async function sendOne(
	run: Run,
	env: OrderMailEnv,
	send: OrderSend,
	left: number
): Promise<{ sent: number; done: boolean }> {
	const about = await aboutOf(run.db, send.serviceId, send.service);
	if (!about) return { sent: 0, done: true };
	const href = await printHref(env, run.origin, send.id);
	// "Never include" added after the press still wins: nobody left out gets it.
	const never = new Set(
		(await orderPeopleRules(run.db))
			.filter((r) => r.mode === 'never')
			.map((r) => r.person.trim().toLowerCase())
	);
	let sent = 0;
	let open = false;
	for (const person of send.people) {
		if (never.has(person.trim().toLowerCase())) continue;
		if (sent >= left) {
			open = true;
			break;
		}
		const outcome = await sendToMember(run, {
			kind: 'order',
			ref: send.id,
			person,
			setting: 'order',
			essential: true,
			now: true,
			guardian: 'instead',
			team: 'worship',
			fromName: WORSHIP_FROM_NAME,
			digest: {
				title: orderSubject(about),
				line: 'Order of service',
				path: `/my/schedule/${about.date}`
			},
			build: (links) =>
				orderEmail({
					about,
					items: send.items,
					note: send.note,
					senderFirst: first(send.by),
					printHref: href,
					links
				})
		});
		if (outcome === 'sent') sent++;
		if (outcome === 'failed' || outcome === 'held') open = true;
	}
	return { sent, done: !open };
}

/**
 * The 5-minute pull's part: every press still waiting, oldest first, at most BATCH emails in all.
 * Never throws. Off (no sender, or MAIL_ORDER "off") sends nothing and leaves the rows waiting.
 */
export async function runOrderMail(
	db: D1Database,
	env: OrderMailEnv,
	now = new Date(),
	deps: MailDeps = {}
): Promise<number> {
	try {
		// Off anywhere (no sender, MAIL_ORDER "off", or the leaders' switch): the presses wait.
		if (!(await orderMailState(db, env)).on) return 0;
		const pending = await pendingOrderSends(db, now);
		if (!pending.length) return 0;
		const run = await startRun(db, env, now, deps);
		if (!run) return 0;
		let sent = 0;
		for (const send of pending) {
			if (sent >= BATCH) break;
			// Claimed for sending: "Cancel" stops working from here. A cancel that came first wins.
			if (!(await startOrderSend(db, send.id, now))) continue;
			const r = await sendOne(run, env, send, BATCH - sent);
			sent += r.sent;
			if (r.done) await finishOrderSend(db, send.id, now);
		}
		if (sent) console.log(`[order mail] sent ${sent}`);
		return sent;
	} catch (e) {
		console.error('[order mail] stopped', (e as Error).name);
		return 0;
	}
}
