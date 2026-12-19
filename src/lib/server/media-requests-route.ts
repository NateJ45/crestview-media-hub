// What /my/requests (the team's page, with the leaders' board on it for `requests.manage`) and the
// old address /admin/requests (now a 308 that still takes posts from a tab left open) share: the
// requester's own list, the send and withdraw actions, and the leaders' board data. Every action checks its capability again (layout guards do not
// cover form actions). The requester is `personKey(locals)`, never a form field.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { todayIso, listPeople } from './db.js';
import { requireCan } from './guards.js';
import { personKey } from './person-key.js';
import { personKeyOf, resolvePersonKey, shortLabel } from './teams-screen.js';
import { isEligible } from './access.js';
import {
	SEND_WORDS,
	archiveRequest,
	assignRequest,
	listGivenTo,
	listMine,
	listRequests,
	makeDraftEvent,
	makeShoot,
	moveRequest,
	sendRequest,
	withdrawRequest,
	type Attachment
} from './media-requests.js';
import {
	dayWords,
	dueWords,
	eventWords,
	firstName,
	type MediaRequest
} from '#lib/media-requests.js';
import { can } from '#lib/capabilities.js';
import { mayManageEvent } from '#lib/events.js';

const salt = () => env.BETTER_AUTH_SECRET ?? '';

/** What the requester sees of their own request: no key, no leader's name. */
export const mineView = (r: MediaRequest, today: string) => ({
	id: r.id,
	kind: r.kind,
	title: r.title,
	details: r.details,
	stage: r.stage,
	answer: r.answer,
	files: r.files,
	createdAt: r.createdAt,
	asked: dayWords(r.createdAt.slice(0, 10)),
	event: eventWords(r),
	due: dueWords(r, today).words,
	// Only a new request can be taken back; after that a leader has it.
	canWithdraw: r.stage === 'new'
});

/** A request a leader gave to this person: what they need to do it, the asker's first name. */
export const givenView = (r: MediaRequest, today: string) => ({
	...mineView(r, today),
	from: firstName(r.requesterName),
	canWithdraw: false
});

export async function loadMineData(locals: App.Locals, url: URL) {
	requireCan(locals, 'requests.send', url);
	const today = todayIso();
	// "Given to me": a guest's typed name must never match an assignee, so rota people only.
	const rota = can(locals.roles, 'team.enter') ? (locals.rota ?? '') : '';
	const [mine, given] = await Promise.all([
		listMine(env.DB, personKey(locals)),
		listGivenTo(env.DB, rota)
	]);
	return {
		today,
		mine: mine.map((r) => mineView(r, today)),
		given: given.map((r) => givenView(r, today))
	};
}

/** The leaders' board: first names only, nothing from a requester's key. */
export async function loadBoardData(locals: App.Locals, url: URL) {
	requireCan(locals, 'requests.manage', url);
	const today = todayIso();
	const [all, people] = await Promise.all([listRequests(env.DB), listPeople(env.DB)]);
	const eligible = people.filter(isEligible).sort((a, b) => a.rota.localeCompare(b.rota));
	const picks = await Promise.all(
		eligible.map(async (p) => ({
			value: await personKeyOf(salt(), p.rota),
			label: shortLabel(p.rota),
			name: p.rota
		}))
	);
	const byName = new Map(picks.map((p) => [p.name, p.value]));
	return {
		today,
		people: picks.map(({ value, label }) => ({ value, label })),
		cards: all.map((r) => {
			const due = dueWords(r, today);
			return {
				id: r.id,
				kind: r.kind,
				stage: r.stage,
				title: r.title,
				details: r.details,
				from: firstName(r.requesterName),
				answer: r.answer,
				due: due.words,
				dueState: due.state,
				event: eventWords(r),
				eventDate: r.eventDate,
				files: r.files,
				assignee: r.assignee ? shortLabel(r.assignee) : '',
				assigneeKey: r.assignee ? (byName.get(r.assignee) ?? '') : '',
				eventId: r.eventId,
				shootId: r.shootId,
				createdAt: r.createdAt,
				// The request's short history, as days only: when it was asked and last moved.
				asked: dayWords(r.createdAt.slice(0, 10)),
				moved: r.stageChangedAt ? dayWords(r.stageChangedAt.slice(0, 10)) : ''
			};
		})
	};
}

export async function sendAction(request: Request, locals: App.Locals, url: URL) {
	requireCan(locals, 'requests.send', url);
	const f = await request.formData();
	const raw = Object.fromEntries(
		[...f.entries()].filter(([, v]) => typeof v === 'string').map(([k, v]) => [k, String(v)])
	);
	const files: Attachment[] = [];
	for (const v of f.getAll('files')) {
		if (typeof v === 'string' || v.size === 0) continue;
		files.push({ name: v.name, bytes: new Uint8Array(await v.arrayBuffer()) });
	}
	const r = await sendRequest(env.DB, env.MEDIA, raw, files, {
		key: personKey(locals),
		name: locals.rota ?? locals.user?.name ?? ''
	});
	if (!r.ok) return fail(400, { message: SEND_WORDS[r.problem], values: raw });
	return { sent: r.request.id };
}

export async function withdrawAction(request: Request, locals: App.Locals, url: URL) {
	requireCan(locals, 'requests.send', url);
	const f = await request.formData();
	const ok = await withdrawRequest(env.DB, String(f.get('id') ?? ''), personKey(locals));
	if (!ok)
		return fail(400, {
			message: 'That request is already with a leader, so it cannot be taken back.'
		});
	return { withdrawn: true };
}

// ---------- leaders ----------

export async function moveAction(request: Request, locals: App.Locals, url: URL) {
	const { rota } = requireCan(locals, 'requests.manage', url);
	const f = await request.formData();
	const r = await moveRequest(
		env.DB,
		String(f.get('id') ?? ''),
		String(f.get('stage') ?? ''),
		rota
	);
	return r.ok ? { ok: true } : fail(400, { message: r.message });
}

/** The detail sheet's Save: stage, the note the requester reads, and who has it. */
export async function updateAction(request: Request, locals: App.Locals, url: URL) {
	const { rota } = requireCan(locals, 'requests.manage', url);
	const f = await request.formData();
	const id = String(f.get('id') ?? '');
	const people = await listPeople(env.DB);
	const key = String(f.get('assignee') ?? '');
	const person = key ? await resolvePersonKey(people, salt(), key) : '';
	if (key && !person) return fail(400, { message: 'Pick someone from the list.' });
	const a = await assignRequest(
		env.DB,
		id,
		person ?? '',
		people.filter(isEligible).map((p) => p.rota),
		rota
	);
	if (!a.ok) return fail(400, { message: a.message });
	const m = await moveRequest(env.DB, id, String(f.get('stage') ?? ''), rota, {
		answer: String(f.get('answer') ?? '')
	});
	return m.ok ? { saved: id } : fail(400, { message: m.message });
}

export async function makeEventAction(request: Request, locals: App.Locals, url: URL) {
	const { rota } = requireCan(locals, 'requests.manage', url);
	// AV events are the coordinators' (AV has no lead): the same check the Events page makes.
	if (!mayManageEvent(locals.roles, 'av'))
		return fail(403, { message: 'Only a coordinator can draft an AV event.' });
	const f = await request.formData();
	const r = await makeDraftEvent(env.DB, String(f.get('id') ?? ''), rota);
	return r.ok ? { eventId: r.id } : fail(400, { message: r.message });
}

export async function makeShootAction(request: Request, locals: App.Locals, url: URL) {
	const { rota } = requireCan(locals, 'requests.manage', url);
	requireCan(locals, 'shoots.manage', url);
	const f = await request.formData();
	const r = await makeShoot(env.DB, String(f.get('id') ?? ''), rota);
	return r.ok ? { shootId: r.id } : fail(400, { message: r.message });
}

export async function archiveAction(request: Request, locals: App.Locals, url: URL) {
	const { rota } = requireCan(locals, 'requests.manage', url);
	const f = await request.formData();
	const ok = await archiveRequest(env.DB, String(f.get('id') ?? ''), rota);
	return ok
		? { archived: true }
		: fail(404, { message: 'That request is not on the board any more.' });
}

export const canManage = (locals: App.Locals) => can(locals.roles, 'requests.manage');

/**
 * /my/requests: your own asks for everyone; the board, and what it needs to make an event or a
 * shoot, only for `requests.manage` (left out of the data for anyone else, never hidden on screen).
 * Both reads start together and each still checks its own capability.
 */
export async function loadRequestsPage(locals: App.Locals, url: URL) {
	const [mine, board] = await Promise.all([
		loadMineData(locals, url),
		canManage(locals) ? loadBoardData(locals, url) : null
	]);
	return {
		...mine,
		...(board
			? {
					board,
					canMakeEvent: mayManageEvent(locals.roles, 'av'),
					canMakeShoot: can(locals.roles, 'shoots.manage')
				}
			: {})
	};
}

type Ev = { request: Request; locals: App.Locals; url: URL };

/** Every action of the requests page, for /my/requests and the old /admin/requests alike. */
export const requestActions = {
	send: ({ request, locals, url }: Ev) => sendAction(request, locals, url),
	withdraw: ({ request, locals, url }: Ev) => withdrawAction(request, locals, url),
	move: ({ request, locals, url }: Ev) => moveAction(request, locals, url),
	update: ({ request, locals, url }: Ev) => updateAction(request, locals, url),
	makeEvent: ({ request, locals, url }: Ev) => makeEventAction(request, locals, url),
	makeShoot: ({ request, locals, url }: Ev) => makeShootAction(request, locals, url),
	archive: ({ request, locals, url }: Ev) => archiveAction(request, locals, url)
};
