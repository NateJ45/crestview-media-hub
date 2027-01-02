// The form actions behind "Add a service", "Copy to another date", templates and "Change this
// service" (docs/REFERENCE.md "Making services"), posted to `/my/schedule` from the list and from a
// service's own page. Every rota write goes through `callAction`. Any leader who may change the
// services every team shares (`services.edit`) may add one; the numbers need each job's own team;
// an order is brought along only for someone who plans orders (`worship.manage`), and it arrives
// not shown. A title, a clear and a delete are here too (service-acts.ts). Nobody is asked to serve, put on, or told.
import { error, fail, type Actions } from '@sveltejs/kit';
import { can, type AnyRole } from '#lib/capabilities.js';
import { catalog } from '#lib/catalog.js';
import type { Action, ServiceChangeAsk } from '#lib/rota-types.js';
import { clockWords, type ChangePreview } from '#lib/service-change.js';
import { itemsToCopy } from '#lib/service-order-edit.js';
import { SPECIAL_SERVICE } from '#lib/service-order.js';
import { byDesk } from '#lib/team-pick.js';
import { dayDate } from '#lib/team.js';
import { requireShared } from './guards.js';
import { send, type RosterDeps } from './roster-setup.js';
import { audit } from './db.js';
import { callAction } from './sheet.js';
import { deskDeps } from './schedule-desk.js';
import { mayOrder, numberTeams, readTemplates, sourceByKey } from './service-make.js';
import { actReach, readAct } from './service-acts.js';
import { clearTeams } from './service-acts-read.js';
import { planChange } from './service-change.js';
import { bandOn } from './band-rota.js';
import { getHubSettings } from './hub-settings.js';
import { getServiceOrder, startServiceOrder } from './service-orders.js';

interface Event {
	request: Request;
	locals: App.Locals;
	url: URL;
}
const text = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const no = (message: string, field?: string, status = 400) => fail(status, { message, field });

/** `need_<job>` fields, as whole numbers. */
export function needs(f: FormData): Record<string, number> {
	const out: Record<string, number> = {};
	for (const [k, v] of f.entries()) if (k.startsWith('need_')) out[k.slice(5)] = Number(v);
	return out;
}

/** Words when a number is for a team this person does not lead; the team is the job's own. */
export function wrongTeam(roles: readonly AnyRole[], jobs: readonly string[]): string | null {
	const mine: readonly string[] = numberTeams(roles);
	for (const key of jobs) {
		const team = catalog().jobs.find((j) => j.key === key)?.team;
		if (team !== 'av' && team !== 'creative') return 'That job is not in the list.';
		if (!mine.includes(team))
			return `${byDesk(team, { av: 'AV', creative: 'Creative' })} leaders change these.`;
	}
	return null;
}

const placeOf = (f: FormData) => {
	const picked = text(f, 'place');
	return picked === 'other'
		? { place: '', placeOther: text(f, 'placeOther') }
		: { place: picked, placeOther: '' };
};
/** "19:00,20:30" as "7:00 pm, 8:30 pm"; null when one is no time. */
function timesWords(raw: string): string | null {
	const list = raw
		.split(',')
		.filter(Boolean)
		.map((t) => clockWords(t));
	return list.every(Boolean) ? list.join(', ') : null;
}

interface From {
	counts: Record<string, number>;
	/** The order's items, ready to copy; empty when there are none or they may not be read. */
	items: unknown;
	ref: string;
}
/** What a new service or template starts from, read again here and never taken from the form. */
async function startFrom(
	db: D1Database,
	roles: readonly AnyRole[],
	key: string,
	withOrder: boolean
): Promise<From | null> {
	if (!key) return { counts: {}, items: [], ref: '' };
	const order = withOrder && mayOrder(roles);
	if (!key.includes('|')) {
		const t = (await readTemplates(db)).find((x) => x.id === key);
		if (!t) return null;
		return {
			counts: JSON.parse(t.counts) as Record<string, number>,
			items: order ? itemsToCopy(JSON.parse(t.items)) : [],
			ref: t.id
		};
	}
	const s = await sourceByKey(db, key);
	if (!s) return null;
	const row = order
		? await getServiceOrder(db, key.slice(0, key.indexOf('|')), key.slice(key.indexOf('|') + 1))
		: null;
	return {
		counts: s.counts,
		items: row && !row.archivedAt ? itemsToCopy(row.items) : [],
		ref: key
	};
}

/** The fields a new service and a template share, checked; a failure to hand back otherwise. */
async function serviceWords(db: D1Database, roles: readonly AnyRole[], f: FormData) {
	const name = text(f, 'name').replace(/\s+/g, ' ');
	if (name.length < 2) return no('Give it a name.', 'name');
	const times = timesWords(text(f, 'times'));
	if (times === null) return no('Set a start time.', 'times');
	const mine = needs(f);
	const wrong = wrongTeam(roles, Object.keys(mine));
	if (wrong) return no(wrong, undefined, 403);
	const from = await startFrom(db, roles, text(f, 'from'), f.get('order') === '1');
	if (!from) return no('What you are copying is not there any more. Pick again.', 'from', 404);
	const place = placeOf(f);
	if (text(f, 'place') === 'other' && !place.placeOther)
		return no('Say where it is.', 'placeOther');
	return {
		name,
		type: text(f, 'type') === 'cont' ? ('cont' as const) : ('trad' as const),
		times,
		// Another team's numbers come from what is copied, as they were; nobody sets them here.
		counts: { ...known(from.counts), ...mine },
		...place,
		from
	};
}
const known = (counts: Record<string, number>) =>
	Object.fromEntries(
		Object.entries(counts).filter(([k]) =>
			catalog().jobs.some((j) => j.key === k && !j.retired && !j.dayWide)
		)
	);

const askOf = (f: FormData): ServiceChangeAsk => ({
	date: text(f, 'date'),
	type: text(f, 'type'),
	id: text(f, 'id'),
	scope: text(f, 'scope') === 'later' ? 'later' : 'date',
	...(f.has('time') ? { time: text(f, 'time') } : {}),
	...(f.has('place') ? placeOf(f) : {}),
	...(Object.keys(needs(f)).length ? { counts: needs(f) } : {}),
	...(f.get('includeChanged') === '1' ? { includeChanged: true } : {})
});

export function serviceMakeActions(deps: (rota: string) => RosterDeps = deskDeps) {
	const go = async (d: RosterDeps, by: string, action: Action, detail: object, label: string) => {
		const r = await send(d, by, action, detail as Record<string, unknown>, label);
		return r.ok ? null : no(r.message, r.field, r.status);
	};
	const refresh = (d: RosterDeps) =>
		d
			.refresh?.()
			.catch((e: Error) => console.error('[services] refresh after write failed', e.message));
	/** For the actions whose answer carries more than "ok". */
	const call = async (d: RosterDeps, by: string, action: Action, detail: object) => {
		const r = await callAction(d.env, action);
		await audit(d.db, by, r.ok ? action.action : `${action.action}:refused`, {
			...detail,
			...(r.ok ? {} : { reason: r.reason })
		});
		return r;
	};

	const acted = async (by: string, action: Action, detail: object) => {
		const d = deps(by);
		const r = await call(d, by, action, detail);
		if (!r.ok)
			return fail(r.reason === 'stale' ? 409 : 400, {
				message: r.message ?? 'The hub could not save that.',
				stale: r.reason === 'stale'
			});
		await refresh(d);
		return { undo: r.undo, message: r.message ?? 'Saved.' };
	};

	return {
		/** One service on one or more dates, or one that repeats. */
		addDates: async ({ request, locals, url }: Event) => {
			const { rota: by } = requireShared(locals, 'services.edit', url);
			const d = deps(by);
			const f = await request.formData();
			const w = await serviceWords(d.db, locals.roles, f);
			if ('status' in w) return w;
			const { from, ...words } = w;
			const dates = text(f, 'dates').split(',').filter(Boolean).sort();
			if (!dates.length) return no('Pick at least one date.', 'dates');
			const rule = text(f, 'repeat');
			if (rule) {
				const until = text(f, 'until');
				const bad = await go(
					d,
					by,
					{
						action: 'addRepeat',
						by,
						...words,
						from: dates[0],
						rule,
						...(until ? { until } : {})
					},
					{ ...words, rule, from: dates[0], until },
					'Repeating service'
				);
				if (bad) return bad;
				await refresh(d);
				return {
					message: `${words.name} now repeats. Its places are open. Rota setup can stop it.`
				};
			}
			const r = await call(
				d,
				by,
				{ action: 'addServiceDates', by, ...words, dates },
				{ ...words, dates }
			);
			if (!r.ok) return no(r.message ?? 'The hub could not save that.', undefined, 409);
			const ids = r.ids ?? [];
			const items = from.items as unknown[];
			let orders = 0;
			for (const serviceId of items.length ? ids : []) {
				const o = await startServiceOrder(d.db, {
					serviceId,
					service: SPECIAL_SERVICE,
					items,
					source: 'copy',
					sourceRef: from.ref,
					by
				});
				if (o.ok) orders++;
			}
			await refresh(d);
			const on = ids.length === 1 ? `on for ${dayDate(dates[0])}` : `on ${ids.length} dates`;
			return {
				ids,
				message:
					`${words.name} is ${on}. Its places are open.` +
					(orders ? ' The order is a draft, not shown yet.' : '')
			};
		},
		/** The toast's Undo after adding: the new dates come off again (kept, not deleted). */
		addUndo: async ({ request, locals, url }: Event) => {
			const { rota: by } = requireShared(locals, 'services.edit', url);
			const d = deps(by);
			const ids = text(await request.formData(), 'ids')
				.split(',')
				.filter(Boolean)
				.slice(0, 120);
			for (const id of ids) {
				const bad = await go(
					d,
					by,
					{ action: 'setSpecialOff', by, id, off: true },
					{ id },
					'This date'
				);
				if (bad) return bad;
			}
			await refresh(d);
			return { message: 'Taken off again.' };
		},
		saveTemplate: async ({ request, locals, url }: Event) => {
			const { rota: by } = requireShared(locals, 'services.edit', url);
			const d = deps(by);
			const w = await serviceWords(d.db, locals.roles, await request.formData());
			if ('status' in w) return w;
			const { from, ...words } = w;
			const r = await call(
				d,
				by,
				{ action: 'saveServiceTemplate', by, ...words, items: from.items as never },
				{ ...words }
			);
			if (!r.ok) return no(r.message ?? 'The hub could not save that.', 'name');
			return { message: `${words.name} is saved as a template.` };
		},
		retireTemplate: async ({ request, locals, url }: Event) => {
			const { rota: by } = requireShared(locals, 'services.edit', url);
			const d = deps(by);
			const f = await request.formData();
			const id = text(f, 'id');
			const retired = text(f, 'op') !== 'back';
			const r = await call(
				d,
				by,
				{ action: 'retireServiceTemplate', by, id, retired },
				{ id, retired }
			);
			if (!r.ok) return no(r.message ?? 'The hub could not save that.', undefined, 404);
			return { message: retired ? 'The template is off the list.' : 'The template is back.' };
		},
		/** Which dates a change reaches, and what each keeps. Writes nothing. */
		previewChange: async ({ request, locals, url }: Event) => {
			const { rota } = requireShared(locals, 'services.edit', url);
			const ask = askOf(await request.formData());
			const wrong = wrongTeam(locals.roles, Object.keys(ask.counts ?? {}));
			if (wrong) return no(wrong, undefined, 403);
			const plan = await planChange(deps(rota).db, ask);
			if (typeof plan === 'string') return no(plan);
			const { words, dates, notes, stamp } = plan;
			return { preview: { words, dates, notes, stamp } satisfies ChangePreview };
		},
		changeService: async ({ request, locals, url }: Event) => {
			const { rota: by } = requireShared(locals, 'services.edit', url);
			const f = await request.formData();
			const ask = askOf(f);
			const wrong = wrongTeam(locals.roles, Object.keys(ask.counts ?? {}));
			if (wrong) return no(wrong, undefined, 403);
			const d = deps(by);
			const r = await call(
				d,
				by,
				{ action: 'changeService', by, stamp: text(f, 'stamp'), ...ask },
				ask
			);
			if (!r.ok)
				return fail(r.reason === 'stale' ? 409 : 400, {
					message: r.message ?? 'The hub could not save that.',
					stale: r.reason === 'stale'
				});
			await refresh(d);
			return { undo: r.undo, message: 'Saved.' };
		},
		undoChange: async ({ request, locals, url }: Event) => {
			const { rota: by } = requireShared(locals, 'services.edit', url);
			const d = deps(by);
			const id = Number(text(await request.formData(), 'id'));
			const row = await d.db
				.prepare(`SELECT who, was FROM service_edits WHERE id = ?1`)
				.bind(Number.isInteger(id) ? id : 0)
				.first<{ who: string; was: string }>();
			if (!row) error(404, 'Not found');
			// Numbers put back are still numbers: their teams' leaders, or whoever made the change.
			const k = JSON.parse(row.was) as { opened: unknown[]; closed: unknown[]; fields: string[] };
			const counted =
				k.opened.length + k.closed.length || k.fields.some((x) => x.startsWith('job:'));
			if (
				counted &&
				row.who !== by &&
				!(['av', 'creative'] as const).every((t) => can(locals.roles, 'jobs.manage', t))
			)
				return no(
					'That change set how many people each team needs, so a leader of both undoes it.',
					undefined,
					403
				);
			const r = await call(d, by, { action: 'undoServiceChange', by, id }, { id });
			if (!r.ok) return no(r.message ?? 'The hub could not undo that.', undefined, 409);
			await refresh(d);
			return { message: r.message ?? 'Undone.' };
		},
		/** A service's title, where it is named in the hub. */
		setTitle: async ({ request, locals, url }: Event) => {
			const { rota: by } = requireShared(locals, 'services.edit', url);
			const f = await request.formData();
			const at = { key: text(f, 'key'), title: text(f, 'title') };
			return acted(by, { action: 'setServiceTitle', by, ...at, was: text(f, 'was') }, at);
		},
		/** Empties what was ticked, of the teams this leader leads. Nobody is told. */
		clearService: async ({ request, locals, url }: Event) => {
			const { rota: by } = requireShared(locals, 'services.edit', url);
			const f = await request.formData();
			const at = { key: text(f, 'key'), parts: f.getAll('parts').join(',').split(',') };
			const teams = clearTeams(locals.roles, bandOn(await getHubSettings(deps(by).db)));
			const order = mayOrder(locals.roles);
			const stamp = text(f, 'stamp');
			return acted(by, { action: 'clearService', by, ...at, teams, order, stamp }, at);
		},
		/** Takes one service off its date; it can be brought back. Nobody is told. */
		deleteService: async ({ request, locals, url }: Event) => {
			const { rota: by } = requireShared(locals, 'services.edit', url);
			const f = await request.formData();
			const key = text(f, 'key');
			return acted(by, { action: 'deleteService', by, key, stamp: text(f, 'stamp') }, { key });
		},
		undoAct: async ({ request, locals, url }: Event) => {
			const { rota: by } = requireShared(locals, 'services.edit', url);
			const d = deps(by);
			const id = Number(text(await request.formData(), 'id'));
			const row = await readAct(d.db, Number.isInteger(id) ? id : 0);
			if (!row) error(404, 'Not found');
			// People and times go back by the teams' own leaders, or by whoever cleared them.
			const { teams, order } = actReach(row);
			const mine = clearTeams(locals.roles, true);
			if (
				row.who !== by &&
				(teams.some((t) => !mine.includes(t)) || (order && !mayOrder(locals.roles)))
			)
				return no(
					'That cleared another team too, so one of its leaders undoes it.',
					undefined,
					403
				);
			return acted(by, { action: 'undoServiceAct', by, id }, { id });
		}
	} satisfies Actions;
}
