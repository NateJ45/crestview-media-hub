// Sending the order of service from the editor (docs/SERVICE-PAGE-PLAN.md section 4 "The send",
// slice 9): open the review, press Send, Cancel before it goes, and keep someone in or out.
//
// The safety rules, all on the server:
// - Every action asks `worship.manage`, and the order must be on a date still to come.
// - Only `send` makes a `service_order_sends` row, and only when a leader presses it: never on
//   save or share, never on a schedule. It sends nothing itself; the pull emails the people the
//   row names (order-mail.ts). With no sender set up it refuses and stores nothing.
// - The people are the ones the review showed: the press names the keys left switched on and
//   their count, and the server works the list out again. If the count is not the same, nothing is
//   stored ("The list changed"). Only people on the list with an address can be named.
// - A press twice for the same version is one row (order-sends.ts); a press with nothing changed
//   since the last send is refused ("Send an update" appears only after a change).
// - Sending also shares: the working copy goes on the page at the same time (`shareServiceOrder`).
//
// The logic is in plain functions (`reviewOrder`, `applySendAction`), so the specs call them with a
// fake environment and the real migrations.
import { can, type AnyRole } from '#lib/capabilities.js';
import { chosenKeys, freezeItems, changedSinceSent, type OrderReview } from '#lib/order-send.js';
import { checkServiceItems, setlistIdsOf, staleWords } from '#lib/service-order.js';
import { setlistKeys } from '../band-setlist.js';
import { servicesInRange, todayIso } from '../db.js';
import { sendsLeftToday } from '../mail.js';
import { publicOrigin } from '../origin.js';
import { aboutOf, orderEmail, orderMailState, type OrderMailEnv } from '../order-mail.js';
import { orderRecipients } from '../order-recipients.js';
import {
	cancelOrderSend,
	latestSendsFor,
	recordOrderSend,
	setOrderPerson,
	type PersonMode
} from '../order-sends.js';
import { getServiceOrder, shareServiceOrder, type ServiceOrderRow } from '../service-orders.js';
import { targetsOf, type OrderTarget } from './order-editor.js';

export type SendEnv = OrderMailEnv & { ADMIN_EMAILS?: string };

export type SendInput =
	| { kind: 'review'; date: string; serviceId: string; service: string; note: string }
	| {
			kind: 'send';
			date: string;
			serviceId: string;
			service: string;
			version: number;
			people: string[];
			count: number;
			note: string;
	  }
	| { kind: 'cancel'; date: string; serviceId: string; service: string; id: string }
	| {
			kind: 'person';
			date: string;
			serviceId: string;
			service: string;
			person: string;
			mode: PersonMode | null;
	  };

export type SendOutcome =
	| { ok: true; message: string; review?: OrderReview; sendId?: string; recipients?: number }
	| { ok: false; status: 400 | 404 | 409; message: string; review?: OrderReview };

const NOT_FOUND = { ok: false, status: 404, message: 'Not found' } as const;

const first = (name: string) => name.trim().split(/\s+/)[0] ?? '';

async function targetFor(
	db: D1Database,
	i: { date: string; serviceId: string; service: string },
	today: string
): Promise<{ t: OrderTarget; rows: Awaited<ReturnType<typeof servicesInRange>> } | null> {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(i.date) || i.date < today) return null;
	const rows = await servicesInRange(db, i.date, i.date);
	const t = targetsOf(rows).find((x) => x.serviceId === i.serviceId && x.service === i.service);
	return t ? { t, rows } : null;
}

/** The review sheet's data for one order: who, the email as it will look, and the mail state. */
export async function reviewOrder(
	db: D1Database,
	env: SendEnv,
	t: OrderTarget,
	rows: Awaited<ReturnType<typeof servicesInRange>>,
	row: ServiceOrderRow,
	by: string,
	note: string,
	now = new Date()
): Promise<OrderReview> {
	const [list, mail, left, keys, about] = await Promise.all([
		orderRecipients(db, t, rows, { adminEmails: env.ADMIN_EMAILS, makeAccounts: true }),
		orderMailState(db, env),
		sendsLeftToday({ ...env, DB: db }, now),
		setlistKeys(db, setlistIdsOf(row.items)),
		aboutOf(db, t.serviceId, t.service)
	]);
	const origin = publicOrigin(env) || 'https://hub.example';
	// The preview's links are placeholders: it is never sent, and no token is signed for it.
	const mail1 = orderEmail({
		about: about ?? { title: t.title, date: t.date, time: null },
		items: freezeItems(row.items, keys),
		note,
		senderFirst: first(by),
		printHref: `${origin}/go/order/preview`,
		links: {
			origin,
			unsubscribe: `${origin}/my/settings#email`,
			settings: `${origin}/my/settings#email`
		}
	});
	return {
		people: list.people,
		never: list.never,
		known: list.known,
		preview: {
			subject: mail1.subject,
			preheader: `The order for ${about?.title ?? t.title}.`,
			html: mail1.html ?? '',
			text: mail1.text ?? ''
		},
		on: mail.on,
		off: mail.off,
		test: mail.test,
		left,
		version: row.version
	};
}

/**
 * Runs one send action for this person. Without `worship.manage`, or naming an order that is not on
 * a date still to come, the answer is the same plain 404 as for anyone else.
 */
export async function applySendAction(
	db: D1Database,
	env: SendEnv,
	roles: readonly AnyRole[],
	by: string,
	i: SendInput,
	opts: { today?: string; now?: Date } = {}
): Promise<SendOutcome> {
	if (!can(roles as AnyRole[], 'worship.manage')) return NOT_FOUND;
	const found = await targetFor(db, i, opts.today ?? todayIso());
	if (!found) return NOT_FOUND;
	const { t, rows } = found;
	const row = await getServiceOrder(db, t.serviceId, t.service);
	if (!row || row.archivedAt) return NOT_FOUND;
	const now = opts.now ?? new Date();

	switch (i.kind) {
		case 'review':
			return {
				ok: true,
				message: '',
				review: await reviewOrder(db, env, t, rows, row, by, i.note, now)
			};

		case 'person': {
			const person = i.person.trim();
			if (!person || person.length > 200)
				return { ok: false, status: 400, message: 'Choose someone first.' };
			// Only someone the hub knows: on the list now, left out, or offered under "Add someone".
			const list = await orderRecipients(db, t, rows, { adminEmails: env.ADMIN_EMAILS });
			const keys = [...list.people, ...list.never, ...list.known].map((p) => p.key.toLowerCase());
			if (!keys.includes(person.toLowerCase()))
				return { ok: false, status: 400, message: 'That person is not in the hub.' };
			await setOrderPerson(db, { person, mode: i.mode, by }, now);
			return {
				ok: true,
				message:
					i.mode === 'always'
						? 'Added. They will get every order from now on.'
						: i.mode === 'never'
							? 'Left out of every order from now on.'
							: 'Back to the usual list.',
				review: await reviewOrder(db, env, t, rows, row, by, '', now)
			};
		}

		case 'cancel': {
			const done = await cancelOrderSend(
				db,
				{ id: i.id, serviceId: t.serviceId, service: t.service, by },
				now
			);
			return done
				? { ok: true, message: 'Cancelled. Nobody got it.' }
				: {
						ok: false,
						status: 409,
						message: 'It has started going out, so it cannot be cancelled now.'
					};
		}

		case 'send': {
			// No sender, or not switched on: explain and store nothing, so nothing waits to go later.
			const mail = await orderMailState(db, env);
			if (!mail.on)
				return {
					ok: false,
					status: 409,
					message:
						mail.off === 'sender'
							? 'Email is not set up in the hub, so nothing was sent.'
							: 'Sending the order is not switched on yet, so nothing was sent.'
				};
			if (row.version !== i.version)
				return {
					ok: false,
					status: 409,
					message: staleWords(first(row.updatedBy), row.updatedAt, now)
				};
			const checked = checkServiceItems(row.items, { requireItems: true });
			if (!checked.ok) return { ok: false, status: 400, message: checked.message };
			const last = (await latestSendsFor(db, [t.serviceId])).get(`${t.serviceId}|${t.service}`);
			// A stopped press ("Not sent") may be pressed again as it is.
			if (last && !last.stoppedAt && !changedSinceSent(last.items, row.items))
				return {
					ok: false,
					status: 409,
					message: 'This order was already sent. Change it to send an update.'
				};
			const list = await orderRecipients(db, t, rows, {
				adminEmails: env.ADMIN_EMAILS,
				makeAccounts: true
			});
			const people = chosenKeys(list.people, i.people);
			if (!people.length) return { ok: false, status: 400, message: 'Nobody is switched on.' };
			if (people.length !== i.count || people.length !== new Set(i.people).size)
				return {
					ok: false,
					status: 409,
					message: 'The list changed while you were looking. Check it again.',
					review: await reviewOrder(db, env, t, rows, row, by, i.note, now)
				};
			// Sending also shares: what goes out is what the page shows.
			let version = row.version;
			const shown = row.shared && JSON.stringify(row.shared) === JSON.stringify(row.items);
			if (!shown) {
				const s = await shareServiceOrder(
					db,
					{ serviceId: t.serviceId, service: t.service, expectedVersion: version, by },
					now
				);
				if (!s.ok)
					return {
						ok: false,
						status: 409,
						message: 'Someone changed this order a moment ago. Reload to see it.'
					};
				version = s.row.version;
			}
			const keys = await setlistKeys(db, setlistIdsOf(row.items));
			const r = await recordOrderSend(
				db,
				{
					serviceId: t.serviceId,
					service: t.service,
					orderVersion: version,
					items: freezeItems(row.items, keys),
					people,
					note: i.note,
					test: mail.test,
					mailOn: mail.on,
					by
				},
				now
			);
			if (!r.ok) return { ok: false, status: 409, message: 'This order was already sent.' };
			return {
				ok: true,
				message: mail.test
					? `Test mode: ${people.length} test emails will go to the test address only.`
					: `Sending to ${people.length} ${people.length === 1 ? 'person' : 'people'}. You can cancel until it starts.`,
				sendId: r.send.id,
				recipients: people.length
			};
		}
	}
}

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

/** The form's fields as one input. Keys come as a JSON list. */
export function sendInputOf(kind: SendInput['kind'], f: FormData): SendInput {
	const base = {
		date: text(f, 'date'),
		serviceId: text(f, 'serviceId'),
		service: text(f, 'service')
	};
	if (kind === 'review') return { kind, ...base, note: text(f, 'note') };
	if (kind === 'cancel') return { kind, ...base, id: text(f, 'id') };
	if (kind === 'person') {
		const m = text(f, 'mode');
		return {
			kind,
			...base,
			person: text(f, 'person'),
			mode: m === 'always' || m === 'never' ? m : null
		};
	}
	let people: string[] = [];
	try {
		const v = JSON.parse(text(f, 'people')) as unknown;
		if (Array.isArray(v))
			people = v.filter((k): k is string => typeof k === 'string').slice(0, 500);
	} catch {
		people = [];
	}
	return {
		kind,
		...base,
		version: Number(text(f, 'version')) || 0,
		people,
		count: Number(text(f, 'count')) || 0,
		note: text(f, 'note')
	};
}
