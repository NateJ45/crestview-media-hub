// The team's to-dos for everyone on the rota: Mine, Open, Everyone, Done; leaders also get Routines.
// App-owned in D1 (src/lib/server/todos.ts); nothing goes to the Sheet and nobody is emailed.
// The person is ALWAYS locals.rota, never a form field; a leader's "give it to" pick is an opaque
// key resolved here (resolvePersonKey). Layout guards do not cover form actions, so every action
// checks its capability again. Only first names leave the server.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { listPeople, todayIso } from '#lib/server/db.js';
import { isEligible } from '#lib/server/access.js';
import { prefillFor } from '#lib/server/chat-prefill.js';
import { requireCan } from '#lib/server/guards.js';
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
const first = (n: string) => n.split(/\s+/)[0] ?? n;

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('rota:data');
	const { rota: name } = requireCan(locals, 'todos.read', url);
	const manage = can(locals.roles, 'todos.manage');
	// Only people on the rota hold to-dos: a guest's name is typed, so it must never match one.
	const onRota = can(locals.roles, 'team.enter');
	const me = onRota ? name : '';
	const today = todayIso();
	// Every read starts together. The list is read beside the routines check, and read again only
	// when that check made a to-do (once a period per routine).
	const peopleP = manage ? listPeople(env.DB) : null;
	const routinesP = manage ? listRoutines(env.DB) : null;
	const prefillP = prefillFor(locals, url);
	const [made, listed] = await Promise.all([runRoutines(env.DB, today), listTodos(env.DB)]);
	const all = made ? await listTodos(env.DB) : listed;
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
	if (peopleP && routinesP) {
		const people = (await peopleP).filter((p) => isEligible(p));
		picks = (
			await Promise.all(
				people.map(async (p) => ({
					value: await personKeyOf(salt(), p.rota),
					label: shortLabel(p.rota)
				}))
			)
		).sort((a, b) => a.label.localeCompare(b.label));
		const byName = new Map(
			people.map((p) => [p.rota, picks.find((k) => k.label === shortLabel(p.rota))?.value])
		);
		for (const t of all)
			if (t.assignee && byName.get(t.assignee)) keyOf[t.id] = byName.get(t.assignee)!;
		routines = await routinesP;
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
		onRota,
		picks,
		keyOf,
		routines: routines.map((r) => ({
			...r,
			who: r.assignee ? first(r.assignee) : null,
			whoKey: r.assignee
				? (picks.find((k) => k.label === shortLabel(r.assignee!))?.value ?? '')
				: ''
		}))
	};
};

/** The assignee a form asks for: nobody, the person themself, or (leaders only) a picked person. */
async function whoFrom(
	value: unknown,
	rota: string,
	manage: boolean
): Promise<{ ok: true; who: string | null } | { ok: false }> {
	const v = String(value ?? 'open');
	if (v === 'open') return { ok: true, who: null };
	if (v === 'me') return { ok: true, who: rota };
	if (!manage) return { ok: false };
	const people = (await listPeople(env.DB)).filter((p) => isEligible(p));
	const name = await resolvePersonKey(people, salt(), v);
	return name ? { ok: true, who: name } : { ok: false };
}

const raw = (f: FormData) => Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]));
const gone = 'That to-do is not on the list any more.';

export const actions: Actions = {
	add: async ({ request, locals, url }) => {
		requireCan(locals, 'todos.read', url);
		const { rota } = requireCan(locals, 'team.enter', url);
		const manage = can(locals.roles, 'todos.manage');
		const f = await request.formData();
		const who = await whoFrom(f.get('who'), rota, manage);
		if (!who.ok) return fail(400, { message: 'Choose someone from the list.', values: raw(f) });
		const r = await createTodo(env.DB, raw(f), who.who, rota);
		if (!r.ok)
			return fail(400, {
				message: TODO_PROBLEM_WORDS[r.problem as keyof typeof TODO_PROBLEM_WORDS],
				values: raw(f)
			});
		return { added: r.todo.id };
	},
	edit: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'todos.manage', url);
		const f = await request.formData();
		const id = url.searchParams.get('id') ?? '';
		const who = await whoFrom(f.get('who'), rota, true);
		if (!who.ok) return fail(400, { id, message: 'Choose someone from the list.' });
		const r = await updateTodo(env.DB, id, raw(f), who.who, rota);
		if (!r.ok)
			return fail(400, {
				id,
				message: r.problem === 'missing' ? gone : TODO_PROBLEM_WORDS[r.problem]
			});
		return { id, saved: true };
	},
	take: async ({ locals, url }) => {
		requireCan(locals, 'todos.read', url);
		const { rota } = requireCan(locals, 'team.enter', url);
		const id = url.searchParams.get('id') ?? '';
		const r = await takeTodo(env.DB, id, rota);
		if (!r.ok) return fail(400, { id, message: TAKE_WORDS[r.reason] });
		return { id, done: 'taken' as const };
	},
	release: async ({ locals, url }) => {
		requireCan(locals, 'todos.read', url);
		const { rota } = requireCan(locals, 'team.enter', url);
		const id = url.searchParams.get('id') ?? '';
		if (!(await releaseTodo(env.DB, id, rota)))
			return fail(400, { id, message: 'There was no to-do of yours to give back.' });
		return { id, done: 'released' as const };
	},
	done: async ({ locals, url }) => {
		requireCan(locals, 'todos.read', url);
		const { rota } = requireCan(locals, 'team.enter', url);
		const id = url.searchParams.get('id') ?? '';
		if (!(await setDone(env.DB, id, rota, true, can(locals.roles, 'todos.manage'))))
			return fail(400, { id, message: 'That one is not yours to tick, or it is already done.' });
		return { id, done: 'done' as const };
	},
	reopen: async ({ locals, url }) => {
		requireCan(locals, 'todos.read', url);
		const { rota } = requireCan(locals, 'team.enter', url);
		const id = url.searchParams.get('id') ?? '';
		if (!(await setDone(env.DB, id, rota, false, can(locals.roles, 'todos.manage'))))
			return fail(400, { id, message: 'That one cannot be opened again.' });
		return { id, done: 'reopened' as const };
	},
	archive: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'todos.manage', url);
		const id = url.searchParams.get('id') ?? '';
		if (!(await archiveTodo(env.DB, id, rota))) return fail(404, { id, message: gone });
		return { id, done: 'archived' as const };
	},
	routine: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'todos.manage', url);
		const f = await request.formData();
		const who = await whoFrom(f.get('who'), rota, true);
		if (!who.ok) return fail(400, { message: 'Choose someone from the list.', values: raw(f) });
		const r = await createRoutine(env.DB, raw(f), who.who, rota);
		if (!r.ok) return fail(400, { message: TODO_PROBLEM_WORDS[r.problem], values: raw(f) });
		await runRoutines(env.DB, todayIso());
		return { routineAdded: r.routine.id };
	},
	routineState: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'todos.manage', url);
		const to = url.searchParams.get('to');
		if (to !== 'pause' && to !== 'resume' && to !== 'archive')
			return fail(400, { message: 'Pick pause, resume or archive.' });
		if (!(await setRoutineState(env.DB, url.searchParams.get('id') ?? '', to, rota)))
			return fail(404, { message: 'That routine is not on the list any more.' });
		return { routineChanged: to };
	}
};
