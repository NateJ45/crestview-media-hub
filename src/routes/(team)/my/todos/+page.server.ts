// The team's to-dos for every team: Mine, Open, Everyone, Done; leaders also get Routines.
// App-owned in D1 (src/lib/server/todos.ts); nothing goes to the Sheet and nobody is emailed.
// The person is ALWAYS personKey(locals), never a form field (a rota name, or guest:<id>); a leader's "give it to" pick is an opaque
// key resolved here (resolvePersonKey). Layout guards do not cover form actions, so every action
// checks its capability again. Only first names leave the server.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { listPeople, todayIso } from '#lib/server/db.js';
import { isEligible } from '#lib/server/access.js';
import { prefillFor } from '#lib/server/chat-prefill.js';
import { guestFirstNames, holderFirst, teamGuests } from '#lib/server/guest-names.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { personKeyOf, resolvePersonKey, shortLabel } from '#lib/server/teams-screen.js';
import {
	TAKE_WORDS,
	archiveTodo,
	createRoutine,
	createTodo,
	listRoutines,
	listTodos,
	releaseTodo,
	runRoutines,
	setDone,
	setRoutineState,
	takeTodo,
	updateTodo
} from '#lib/server/todos.js';
import { TODO_PROBLEM_WORDS, todoViews, type Todo } from '#lib/todos.js';
import type { Actions, PageServerLoad } from './$types';

const salt = () => env.BETTER_AUTH_SECRET ?? '';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('rota:data');
	requireCan(locals, 'todos.read', url);
	const manage = can(locals.roles, 'todos.manage');
	// A guest is guest:<id>, so their typed name never matches a Roster person's to-do.
	const me = personKey(locals);
	const today = todayIso();
	// Every read starts together. The list is read beside the routines check, and read again only
	// when that check made a to-do (once a period per routine).
	const peopleP = manage ? listPeople(env.DB) : null;
	const routinesP = manage ? listRoutines(env.DB) : null;
	const prefillP = prefillFor(locals, url);
	const [made, listed] = await Promise.all([runRoutines(env.DB, today), listTodos(env.DB)]);
	const all = made ? await listTodos(env.DB) : listed;
	const names = await guestFirstNames(
		env.DB,
		all.flatMap((t) => (t.assignee ? [t.assignee] : []))
	);
	const first = (n: string) => holderFirst(n, names);
	const v = todoViews(all, me, today);
	const view = (t: Todo) => ({
		id: t.id,
		title: t.title,
		note: t.note,
		kind: t.kind,
		due: t.due,
		status: t.status,
		doneAt: t.doneAt,
		routine: !!t.routineId,
		mine: !!me && t.assignee === me,
		who: t.assignee ? first(t.assignee) : null
	});
	// The view (?tab=) is read by the page, never here: a tab click then makes no request at all
	// (src/lib/view-param.ts). Every view's rows are in the answer below.
	let picks: { value: string; label: string }[] = [];
	let keyOf: Record<string, string> = {};
	let routines: Awaited<ReturnType<typeof listRoutines>> = [];
	let whoKeys = new Map<string, string>();
	if (peopleP && routinesP) {
		const everyone = await peopleP;
		const [guests, own] = await Promise.all([
			teamGuests(env.DB, everyone, env.ADMIN_EMAILS),
			guestFirstNames(
				env.DB,
				(await routinesP).flatMap((r) => (r.assignee ? [r.assignee] : []))
			)
		]);
		for (const [k, v] of own) names.set(k, v);
		// Who can be given one: On rota people, then the Creative and Worship teams off the Roster.
		const holders = [
			...everyone
				.filter((p) => isEligible(p))
				.map((p) => ({ key: p.rota, label: shortLabel(p.rota) })),
			...guests.map((g) => ({ key: g.key, label: g.name }))
		];
		const valueOf = new Map<string, string>();
		const seen = new Map<string, number>();
		for (const h of holders) {
			const twins = holders.filter((x) => x.label === h.label).length;
			const nth = (seen.get(h.label) ?? 0) + 1;
			seen.set(h.label, nth);
			const value = await personKeyOf(salt(), h.key);
			valueOf.set(h.key, value);
			picks.push({ value, label: twins > 1 ? `${h.label} (${nth})` : h.label });
		}
		picks.sort((a, b) => a.label.localeCompare(b.label));
		for (const t of all) {
			const value = t.assignee ? valueOf.get(t.assignee) : undefined;
			if (value) keyOf[t.id] = value;
		}
		routines = await routinesP;
		whoKeys = valueOf;
	}
	return {
		// A chat message's "Make a to-do": its words for the Add sheet (chat-prefill.ts).
		prefill: await prefillP,
		today,
		mine: v.mine.map(view),
		open: v.open.map(view),
		everyone: v.everyone.map(view),
		month: v.everyone.filter((t) => t.due).map(view),
		done: v.done.map(view),
		canManage: manage,
		picks,
		keyOf,
		routines: routines.map((r) => ({
			...r,
			who: r.assignee ? first(r.assignee) : null,
			whoKey: r.assignee ? (whoKeys.get(r.assignee) ?? '') : ''
		}))
	};
};

/** The assignee a form asks for: nobody, the person themself, or (leaders only) a picked person. */
async function whoFrom(
	value: unknown,
	me: string,
	manage: boolean
): Promise<{ ok: true; who: string | null } | { ok: false }> {
	const v = String(value ?? 'open');
	if (v === 'open') return { ok: true, who: null };
	if (v === 'me') return { ok: true, who: me };
	if (!manage) return { ok: false };
	const people = await listPeople(env.DB);
	const name = await resolvePersonKey(people, salt(), v);
	if (name) return { ok: true, who: name };
	for (const g of await teamGuests(env.DB, people, env.ADMIN_EMAILS))
		if ((await personKeyOf(salt(), g.key)) === v) return { ok: true, who: g.key };
	return { ok: false };
}

const raw = (f: FormData) => Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]));
const gone = 'That to-do is not on the list any more.';

export const actions: Actions = {
	add: async ({ request, locals, url }) => {
		requireCan(locals, 'todos.read', url);
		const me = personKey(locals);
		const manage = can(locals.roles, 'todos.manage');
		const f = await request.formData();
		const who = await whoFrom(f.get('who'), me, manage);
		if (!who.ok) return fail(400, { message: 'Choose someone from the list.', values: raw(f) });
		const r = await createTodo(env.DB, raw(f), who.who, me);
		if (!r.ok)
			return fail(400, {
				message: TODO_PROBLEM_WORDS[r.problem as keyof typeof TODO_PROBLEM_WORDS],
				values: raw(f)
			});
		return { added: r.todo.id };
	},
	edit: async ({ request, locals, url }) => {
		requireCan(locals, 'todos.manage', url);
		const me = personKey(locals);
		const f = await request.formData();
		const id = url.searchParams.get('id') ?? '';
		const who = await whoFrom(f.get('who'), me, true);
		if (!who.ok) return fail(400, { id, message: 'Choose someone from the list.' });
		const r = await updateTodo(env.DB, id, raw(f), who.who, me);
		if (!r.ok)
			return fail(400, {
				id,
				message: r.problem === 'missing' ? gone : TODO_PROBLEM_WORDS[r.problem]
			});
		return { id, saved: true };
	},
	take: async ({ locals, url }) => {
		requireCan(locals, 'todos.read', url);
		const me = personKey(locals);
		const id = url.searchParams.get('id') ?? '';
		const r = await takeTodo(env.DB, id, me);
		if (!r.ok) return fail(400, { id, message: TAKE_WORDS[r.reason] });
		return { id, done: 'taken' as const };
	},
	release: async ({ locals, url }) => {
		requireCan(locals, 'todos.read', url);
		const me = personKey(locals);
		const id = url.searchParams.get('id') ?? '';
		if (!(await releaseTodo(env.DB, id, me)))
			return fail(400, { id, message: 'There was no to-do of yours to give back.' });
		return { id, done: 'released' as const };
	},
	done: async ({ locals, url }) => {
		requireCan(locals, 'todos.read', url);
		const me = personKey(locals);
		const id = url.searchParams.get('id') ?? '';
		if (!(await setDone(env.DB, id, me, true, can(locals.roles, 'todos.manage'))))
			return fail(400, { id, message: 'That one is not yours to tick, or it is already done.' });
		return { id, done: 'done' as const };
	},
	reopen: async ({ locals, url }) => {
		requireCan(locals, 'todos.read', url);
		const me = personKey(locals);
		const id = url.searchParams.get('id') ?? '';
		if (!(await setDone(env.DB, id, me, false, can(locals.roles, 'todos.manage'))))
			return fail(400, { id, message: 'That one cannot be opened again.' });
		return { id, done: 'reopened' as const };
	},
	archive: async ({ locals, url }) => {
		requireCan(locals, 'todos.manage', url);
		const me = personKey(locals);
		const id = url.searchParams.get('id') ?? '';
		if (!(await archiveTodo(env.DB, id, me))) return fail(404, { id, message: gone });
		return { id, done: 'archived' as const };
	},
	routine: async ({ request, locals, url }) => {
		requireCan(locals, 'todos.manage', url);
		const me = personKey(locals);
		const f = await request.formData();
		const who = await whoFrom(f.get('who'), me, true);
		if (!who.ok) return fail(400, { message: 'Choose someone from the list.', values: raw(f) });
		const r = await createRoutine(env.DB, raw(f), who.who, me);
		if (!r.ok) return fail(400, { message: TODO_PROBLEM_WORDS[r.problem], values: raw(f) });
		await runRoutines(env.DB, todayIso());
		return { routineAdded: r.routine.id };
	},
	routineState: async ({ locals, url }) => {
		requireCan(locals, 'todos.manage', url);
		const me = personKey(locals);
		const to = url.searchParams.get('to');
		if (to !== 'pause' && to !== 'resume' && to !== 'archive')
			return fail(400, { message: 'Pick pause, resume or archive.' });
		if (!(await setRoutineState(env.DB, url.searchParams.get('id') ?? '', to, me)))
			return fail(404, { message: 'That routine is not on the list any more.' });
		return { routineChanged: to };
	}
};
