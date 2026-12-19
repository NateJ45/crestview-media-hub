// The music on a service (docs/FEATURE-RULES.md "Music files"): links, files used before, taking
// one off, its details, and "Send the music". A file itself comes in at POST /music-file. Every
// action asks `worship.manage` on the server and names an order on a date still to come. None of
// them writes an order, its history or an alert; only `send` can lead to an email, and it stores a
// press for the pull behind the review, or nothing at all while sending is off.
import { error, fail } from '@sveltejs/kit';
import type { Actions } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { can, type AnyRole } from '#lib/capabilities.js';
import { checkDetails, cleanLink, type MusicOffer } from '#lib/music.js';
import { fileCount, WAIT_EMPTY, WAIT_SHOW, type MusicReview } from '#lib/music-send.js';
import { servicesInRange, todayIso } from '../db.js';
import { requireCan } from '../guards.js';
import { sendsLeftToday } from '../mail.js';
import { musicEmail, musicToSend } from '../music-mail.js';
import { musicRecipients } from '../music-recipients.js';
import { cancelMusicSend, recordMusicSend } from '../music-sends.js';
import {
	addMusicLink,
	changeMusic,
	keepMusicWith,
	musicOffers,
	musicPlace,
	putMusicBack,
	retireMusic,
	takeMusicOff,
	useMusicAgain,
	type MusicPlace
} from '../music-store.js';
import { aboutOf, orderMailState } from '../order-mail.js';
import { cleanNote } from '../order-sends.js';
import { publicOrigin } from '../origin.js';
import type { SendEnv } from './order-send-actions.js';

export type MusicActionKind =
	| 'link'
	| 'offers'
	| 'use'
	| 'off'
	| 'back'
	| 'retire'
	| 'change'
	| 'keep'
	| 'review'
	| 'send'
	| 'cancel';

export type MusicFields = Partial<Record<string, string>> & {
	date: string;
	serviceId: string;
	service: string;
};

export type MusicOutcome =
	| {
			ok: true;
			message: string;
			offers?: MusicOffer[];
			review?: MusicReview;
			useId?: number;
			sendId?: string;
	  }
	| { ok: false; status: 400 | 404 | 409; message: string; review?: MusicReview };

const NOT_FOUND = { ok: false, status: 404, message: 'Not found' } as const;
const no = (message: string, status: 400 | 409 = 400) => ({ ok: false, status, message }) as const;
const GONE = 'It has changed since. Reload the page to see it now.';

const list = (v: string | undefined): string[] => {
	try {
		const x: unknown = JSON.parse(v ?? '[]');
		return Array.isArray(x)
			? x.filter((k): k is string => typeof k === 'string').slice(0, 500)
			: [];
	} catch {
		return [];
	}
};
const first = (name: string) => name.trim().split(/\s+/)[0] ?? '';

/** Who would get the music, what it looks like, and whether it can go now. Stores nothing. */
export async function reviewMusic(
	db: D1Database,
	mailEnv: SendEnv,
	t: MusicPlace['t'],
	by: string,
	note: string,
	now = new Date()
): Promise<MusicReview> {
	const [music, people, mail, left, about] = await Promise.all([
		musicToSend(db, t),
		musicRecipients(db, t, { adminEmails: mailEnv.ADMIN_EMAILS }),
		orderMailState(db, mailEnv, 'music'),
		sendsLeftToday({ ...mailEnv, DB: db }, now),
		aboutOf(db, t.serviceId, t.service)
	]);
	const origin = publicOrigin(mailEnv) || 'https://hub.example';
	const settings = `${origin}/my/settings#email`;
	const m = musicEmail({
		about: about ?? { title: t.title, date: t.date, time: null },
		songs: music.songs,
		note: cleanNote(note),
		senderFirst: first(by),
		links: { origin, unsubscribe: settings, settings }
	});
	return {
		people,
		songs: music.songs,
		preview: {
			subject: m.subject,
			preheader: 'The songs, keys and files for this service.',
			html: m.html ?? ''
		},
		on: mail.on,
		off: mail.off,
		test: mail.test,
		left,
		sig: music.sig,
		unshown: music.unshown,
		wait: !music.shown ? WAIT_SHOW : !fileCount(music.songs) ? WAIT_EMPTY : ''
	};
}

export async function applyMusicAction(
	db: D1Database,
	mailEnv: SendEnv,
	roles: readonly AnyRole[],
	by: string,
	kind: MusicActionKind,
	f: MusicFields,
	opts: { today?: string; now?: Date } = {}
): Promise<MusicOutcome> {
	if (!can(roles as AnyRole[], 'worship.manage')) return NOT_FOUND;
	if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date) || f.date < (opts.today ?? todayIso())) return NOT_FOUND;
	const now = opts.now ?? new Date();
	const p = await musicPlace(db, {
		date: f.date,
		serviceId: f.serviceId,
		service: f.service,
		itemId: f.itemId ?? ''
	});
	if (!p) return f.itemId ? no('Give the item a name first, then add its music.', 409) : NOT_FOUND;
	const id = f.id ?? '';
	const useId = Number(f.useId) || 0;
	// Music shared with the same item in the day's other service may be taken off from either.
	const day = async () => (await servicesInRange(db, f.date, f.date)).map((r) => r.id);
	const details = () =>
		checkDetails({ label: f.label ?? '', part: f.part ?? '', songKey: f.songKey ?? '' });

	switch (kind) {
		case 'link': {
			const url = cleanLink(f.url ?? '');
			if (!url) return no('That is not a web address. Copy it from the top of the page it is on.');
			const d = details();
			if (!d.ok) return no(d.message);
			const r = await addMusicLink(db, p, { ...d, url }, by, now);
			return r.ok ? { ok: true, message: 'Link added.' } : no(r.message);
		}
		case 'offers':
			return { ok: true, message: '', offers: await musicOffers(db, p) };
		case 'use': {
			const n = await useMusicAgain(db, p, list(f.ids), by, now);
			return n ? { ok: true, message: n === 1 ? 'Added.' : `${n} added.` } : no(GONE, 409);
		}
		case 'off':
			return (await takeMusicOff(db, await day(), useId, by, now))
				? { ok: true, message: 'Taken off. It is kept for next time.', useId }
				: no(GONE, 409);
		case 'back':
			return (await putMusicBack(db, await day(), useId))
				? { ok: true, message: 'Put back.' }
				: no(GONE, 409);
		case 'retire':
			return (await retireMusic(db, id, by, now))
				? { ok: true, message: 'It will not be offered again.' }
				: no(GONE, 409);
		case 'change': {
			const d = details();
			if (!d.ok) return no(d.message);
			return (await changeMusic(db, id, d, by)) ? { ok: true, message: 'Saved.' } : no(GONE, 409);
		}
		case 'keep':
			return p.item && (await keepMusicWith(db, id, p.item.title, by))
				? { ok: true, message: 'Kept with this song.' }
				: no(GONE, 409);
		case 'review':
			return {
				ok: true,
				message: '',
				review: await reviewMusic(db, mailEnv, p.t, by, f.note ?? '', now)
			};
		case 'cancel':
			return (await cancelMusicSend(
				db,
				{ id, serviceId: p.t.serviceId, service: p.t.service, by },
				now
			))
				? { ok: true, message: 'Cancelled. Nobody got it.' }
				: no('It has started going out, so it cannot be cancelled now.', 409);
		case 'send': {
			const mail = await orderMailState(db, mailEnv, 'music');
			// Not switched on: say so and store nothing, so nothing waits to go later.
			if (!mail.on)
				return no(
					mail.off === 'sender'
						? 'Email is not set up in the hub, so nothing was sent.'
						: 'Sending the music is not switched on yet, so nothing was sent.',
					409
				);
			const review = await reviewMusic(db, mailEnv, p.t, by, f.note ?? '', now);
			if (review.wait) return { ...no(review.wait, 409), review };
			const want = new Set(list(f.people).map((k) => k.trim().toLowerCase()));
			const people = review.people
				.filter((x) => x.reachable && want.has(x.key.trim().toLowerCase()))
				.map((x) => x.key);
			if (!people.length) return no('Nobody is switched on.');
			const same = review.sig === f.sig && people.length === Number(f.count);
			if (!same || people.length !== want.size)
				return {
					...no('The music or the list changed while you were looking. Check it again.', 409),
					review
				};
			const sent = await recordMusicSend(
				db,
				{
					serviceId: p.t.serviceId,
					service: p.t.service,
					date: p.t.date,
					sig: review.sig,
					songs: review.songs,
					people,
					note: f.note ?? '',
					test: mail.test,
					mailOn: mail.on,
					by
				},
				now
			);
			if (!sent) return no('This music was already sent.', 409);
			return {
				ok: true,
				message: mail.test
					? `Test mode: ${people.length} test emails will go to the test address only.`
					: `Sending to ${people.length} ${people.length === 1 ? 'person' : 'people'}. You can cancel until it starts.`,
				sendId: sent.id
			};
		}
	}
}

function action(kind: MusicActionKind): Actions[string] {
	return async ({ request, locals, url }) => {
		const w = requireCan(locals, 'worship.manage', url);
		const form = await request.formData();
		const fields = Object.fromEntries(
			[...form].map(([k, v]) => [k, typeof v === 'string' ? v : ''])
		);
		const out = await applyMusicAction(
			env.DB,
			env as unknown as SendEnv,
			locals.roles,
			w.rota || w.user.name || 'Leader',
			kind,
			{ date: '', serviceId: '', service: '', ...fields }
		);
		if (!out.ok) {
			if (out.status === 404) error(404, 'Not found');
			const { ok: _ok, status, ...rest } = out;
			return fail(status, rest);
		}
		const { ok: _ok, ...rest } = out;
		return rest;
	};
}

export const musicActions: Actions = {
	musicLink: action('link'),
	musicOffers: action('offers'),
	musicUse: action('use'),
	musicOff: action('off'),
	musicBack: action('back'),
	musicRetire: action('retire'),
	musicChange: action('change'),
	musicKeep: action('keep'),
	musicReview: action('review'),
	musicSend: action('send'),
	musicSendCancel: action('cancel')
};
