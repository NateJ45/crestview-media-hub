// The email "Send the music" sends (docs/FEATURE-RULES.md "Music files"): the songs in order with
// key, who leads and the note for the worship team, and a button to each file and link. A file
// opens in the hub after sign-in, checked again there (`mayOpenMusic`): never an attachment.
//
// Sends ONLY what a leader's press stored (`music_sends`), through `sendToMember`, so a person's own
// "off", a leader's hold, a guardian instead of a child and test mode all hold. Off unless switched
// on, and fail closed, exactly as the order's email: a sender, MAIL_ORDER exactly "on" AND the
// leaders' own switch for this email ("Music for a service", off until someone turns it on).
import { editorKey } from '#lib/service-order-edit.js';
import { setlistIdsOf } from '#lib/service-order.js';
import { musicHref, noMusic } from '#lib/music.js';
import { musicSig, sentSongs, type SentSong } from '#lib/music-send.js';
import type { StopReason } from '#lib/order-send.js';
import { targetsOf } from '#lib/order-targets.js';
import { churchTime } from '#lib/push-rules.js';
import { servicePath } from '#lib/service-page.js';
import { setlistKeys } from './band-setlist.js';
import { servicesInRange } from './db.js';
import {
	button,
	fineprint,
	monthDay,
	para,
	quote,
	sectionTitle,
	type MailBlock
} from './email-kit.js';
import type { MailDeps } from './mail.js';
import { sendToMember, startRun, WORSHIP_FROM_NAME, type Links, type Run } from './member-mail.js';
import {
	finishMusicSend,
	pendingMusicSends,
	startMusicSend,
	stopMusicSend,
	type MusicSend
} from './music-sends.js';
import { musicOn } from './music-store.js';
import { aboutOf, orderMailState, type OrderAbout, type OrderMailEnv } from './order-mail.js';
import { BATCH, PICKUP_MINUTES } from './order-sends.js';
import { getServiceOrder } from './service-orders.js';
import { memberEmail } from './sunday-mail.js';

/** The music of one service as people can see it now: only an order that has been shown. */
export async function musicToSend(
	db: D1Database,
	i: { date: string; serviceId: string; service: string }
): Promise<{ songs: SentSong[]; sig: string; shown: boolean; unshown: boolean }> {
	const [order, rows] = await Promise.all([
		getServiceOrder(db, i.serviceId, i.service),
		servicesInRange(db, i.date, i.date)
	]);
	const here = targetsOf(rows).some((t) => t.serviceId === i.serviceId && t.service === i.service);
	if (!here || !order || order.archivedAt || !order.shared)
		return { songs: [], sig: '', shown: false, unshown: false };
	const [music, keys] = await Promise.all([
		musicOn(db, rows, false),
		setlistKeys(db, setlistIdsOf(order.shared))
	]);
	const songs = sentSongs(
		order.shared,
		music.get(editorKey(i.serviceId, i.service)) ?? noMusic(),
		keys
	);
	return {
		songs,
		sig: musicSig(songs),
		shown: true,
		unshown: JSON.stringify(order.shared) !== JSON.stringify(order.items)
	};
}

export const musicSubject = (a: OrderAbout) => `Music: ${a.title}, ${monthDay(a.date)}`;

export function musicBlocks(i: {
	songs: readonly SentSong[];
	note: string;
	senderFirst: string;
	origin: string;
	date: string;
}): MailBlock[] {
	const blocks: MailBlock[] = [];
	if (i.note.trim()) blocks.push(quote(`From ${i.senderFirst || 'the worship leader'}`, i.note));
	for (const s of i.songs) {
		blocks.push(sectionTitle(s.title));
		const line = [s.key ? `Key of ${s.key}` : '', s.who ? `${s.who} leads` : '']
			.filter(Boolean)
			.join(', ');
		if (line) blocks.push(para(`${line}.`));
		if (s.note) blocks.push(para(s.note));
		for (const f of s.files)
			blocks.push(button(f.words, f.url || `${i.origin}${musicHref(f.id)}`, { quiet: true }));
	}
	blocks.push(button('Open it in the hub', `${i.origin}${servicePath(i.date, 'order')}`));
	blocks.push(
		fineprint(
			'Files open in the hub after you sign in. They are for the people serving, so please do not pass them on.'
		)
	);
	return blocks;
}

export function musicEmail(i: {
	about: OrderAbout;
	songs: readonly SentSong[];
	note: string;
	senderFirst: string;
	links: Links;
}) {
	const when = `${monthDay(i.about.date)}${i.about.time ? `, ${i.about.time}` : ''}`;
	return memberEmail({
		subject: musicSubject(i.about),
		preheader: `The songs, keys and files for ${i.about.title}, ${when}.`,
		label: 'Music',
		heading: `${i.about.title}, ${when}`,
		blocks: musicBlocks({ ...i, origin: i.links.origin, date: i.about.date }),
		why: 'You got this because a worship leader sent this music to the people singing and playing. You can turn these emails off in your email settings.',
		links: i.links
	});
}

/** Why the pull must never deliver this press, or null when it may (as order-mail.ts `stopReason`). */
export function musicStopReason(
	s: MusicSend,
	ctx: { on: boolean; test: boolean; now: Date; sig: string; exists: boolean }
): StopReason | null {
	if (!s.mailOn || !ctx.on) return 'switched-off';
	if (s.test && !ctx.test) return 'test-off';
	if (!ctx.exists || s.date < churchTime(ctx.now).day) return 'past';
	if (s.startedAt) return null;
	if (ctx.now.getTime() - Date.parse(s.at) > PICKUP_MINUTES * 60_000) return 'late';
	return ctx.sig === s.sig ? null : 'changed';
}

const first = (name: string) => name.trim().split(/\s+/)[0] ?? '';

async function sendOne(
	run: Run,
	send: MusicSend,
	about: OrderAbout,
	left: number
): Promise<{ sent: number; done: boolean }> {
	let sent = 0;
	let open = false;
	for (const person of send.people) {
		if (sent >= left) return { sent, done: false };
		const outcome = await sendToMember(run, {
			kind: 'music',
			ref: send.id,
			person,
			setting: 'order',
			essential: true,
			now: true,
			guardian: 'instead',
			team: 'worship',
			fromName: WORSHIP_FROM_NAME,
			digest: { title: musicSubject(about), line: 'Music', path: servicePath(about.date, 'order') },
			build: (links) =>
				musicEmail({
					about,
					songs: send.songs,
					note: send.note,
					senderFirst: first(send.by),
					links
				})
		});
		if (outcome === 'sent') sent++;
		if (outcome === 'failed' || outcome === 'held') open = true;
	}
	return { sent, done: !open };
}

/** The 5-minute pull's part: every press still waiting, at most BATCH emails in all. Never throws. */
export async function runMusicMail(
	db: D1Database,
	env: OrderMailEnv,
	now = new Date(),
	deps: MailDeps = {}
): Promise<number> {
	try {
		const pending = await pendingMusicSends(db);
		if (!pending.length) return 0;
		const state = await orderMailState(db, env, 'music');
		const live: { send: MusicSend; about: OrderAbout }[] = [];
		for (const send of pending) {
			const [about, music] = await Promise.all([
				aboutOf(db, send.serviceId, send.service),
				musicToSend(db, send)
			]);
			const why = musicStopReason(send, { ...state, now, sig: music.sig, exists: !!about });
			if (why) await stopMusicSend(db, send.id, why, now);
			else live.push({ send, about: about! });
		}
		if (!live.length) return 0;
		const run = await startRun(db, env, now, deps);
		if (!run) return 0;
		let sent = 0;
		for (const { send, about } of live) {
			if (sent >= BATCH) break;
			if (!(await startMusicSend(db, send.id, now))) continue;
			const r = await sendOne(run, send, about, BATCH - sent);
			sent += r.sent;
			if (r.done) await finishMusicSend(db, send.id, now);
		}
		if (sent) console.log(`[music mail] sent ${sent}`);
		return sent;
	} catch (e) {
		console.error('[music mail] stopped', (e as Error).name);
		return 0;
	}
}
