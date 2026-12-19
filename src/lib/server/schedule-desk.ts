// The Schedule desk's data and actions, shared by the leaders' Schedule pages (/admin/schedule,
// /admin/creative/schedule) and the full rota's Edit switch (/my/schedule?edit=1). One loader and one
// set of actions, so every write still goes through `editActions` / `gapActions` (admin-route.ts,
// gap-actions.ts): `callAction` with `expected`, and each cell checked on the server against its
// desk (`slotTeam`, OTHER_DESK). docs/REFERENCE.md "Schedule".
import { fail, type RequestEvent } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { awayWhy, readsRotaReasons } from '#lib/server/away-reasons.js';
import { recording } from '#lib/server/recorded-answers.js';
import type { RecordInfo } from '#lib/recorded.js';
import { isSlotKey, slotTeam } from '#lib/slots.js';
import { jobsOf } from '#lib/team.js';
import type { AnyRole, LeaderTeam } from '#lib/capabilities.js';
import { byDesk } from '#lib/team-pick.js';
import { ADMIN_WEEKS, scheduleData } from '#lib/server/admin-data.js';
import { gapActions } from '#lib/server/gap-actions.js';
import { cellTeam, editActions, OTHER_DESK } from '#lib/server/admin-route.js';
import type { EditDeps } from '#lib/server/admin-actions.js';
import { supervisionFor } from '#lib/server/minors.js';
import { withSupervision } from '#lib/server/cover-cascade-view.js';
import { cascadeOn } from '#lib/server/hub-settings.js';
import { requestPull } from '#lib/server/sync.js';

/** Everything the Schedule desk draws for one desk (AV: the six service jobs; Creative: Photo and
 *  Video). The caller has already checked who may open it. */
export async function scheduleDesk(
	db: D1Database,
	roles: readonly AnyRole[],
	today: string,
	desk: LeaderTeam = 'av',
	/** Who is looking (`personKey`): their own place is never one to record. */
	viewer = ''
) {
	// Under-18 supervision prompts stay on the AV desk until the Creative rota moves (step 5).
	const minors = desk === 'av' && can(roles, 'minors.read');
	// "Ask in turn" (the setting) starts with the rest; only its supervision prompt waits.
	const [schedule, supervision, inTurn] = await Promise.all([
		scheduleData(db, today, ADMIN_WEEKS, new Date(), desk),
		minors ? supervisionFor(db, today) : [],
		cascadeOn(db)
	]);
	// The calm supervision prompt on a cascade's open ask (minors.read only; the cascade skips
	// nobody). It reads nothing unless a cascade is open.
	const gaps = minors
		? await withSupervision(db, Object.values(schedule.gaps), today).then((list) =>
				Object.fromEntries(list.map((g) => [`${g.id}:${g.slot}`, g]))
			)
		: schedule.gaps;
	// The reasons beside the days away, for this desk's leaders only. Kept out of `scheduleData`, which
	// other pages read too.
	const why = await awayWhy(
		db,
		readsRotaReasons(roles),
		[...schedule.earlier, ...schedule.services],
		today
	);
	// Whose answer may be written down, by `<row id>:<slot>`: who is on it, or who said no to it.
	const canEdit = can(roles, 'rota.edit', desk);
	const records: Record<string, { person: string; record: RecordInfo }> = {};
	if (canEdit) {
		const rows = schedule.services;
		const rec = await recording(
			db,
			rows.map((r) => r.id),
			viewer
		);
		for (const r of rows)
			for (const [slot, st] of Object.entries(schedule.states[r.id] ?? {})) {
				if (!isSlotKey(slot) || slotTeam(slot) !== desk || !st) continue;
				const on = st.status !== 'cant';
				const { record } = rec(
					r.id,
					slot,
					st.who,
					on ? jobsOf(r, st.who).map((j) => slotTeam(j.slot)) : [desk]
				);
				if (record) records[`${r.id}:${slot}`] = { person: st.who, record };
			}
	}
	return {
		...schedule,
		records,
		awayWhy: why,
		gaps,
		supervision,
		inTurn,
		canEdit
	};
}
export type ScheduleDeskData = Awaited<ReturnType<typeof scheduleDesk>>;

export const deskDeps = (rota: string) => ({
	env,
	db: env.DB,
	// Rebuild the mirror in the request, then queue the room's pull (requestPull, sync.ts), so the
	// next load of the Schedule shows the save.
	refresh: () => requestPull(env, true, rota)
});

const AV_KINDS = ['slot', 'note', 'standby', 'learning', 'away', 'seat'] as const;

/** One desk's actions: the AV Schedule's edit kinds and the cover list, or Creative's slot
 *  and cover list (any other cell refused on the server). */
export function scheduleActions(
	desk: LeaderTeam = 'av',
	deps: (rota: string) => EditDeps = deskDeps
) {
	return {
		...editActions(
			byDesk<readonly (typeof AV_KINDS)[number][]>(desk, {
				av: AV_KINDS,
				creative: ['slot', 'seat']
			}),
			deps,
			desk
		),
		...gapActions(deps, desk)
	};
}

/**
 * Both desks behind one set of action names, for a page that edits either (the full rota's Edit
 * switch). An action with a `slot` field goes to that slot's desk (`slotTeam`); the rest (note,
 * standby, learning, away) are AV's. The desk's own action still checks the person and the cell,
 * so this only routes: it never widens who may write.
 */
export function bothDesksActions(deps: (rota: string) => EditDeps = deskDeps) {
	const av = scheduleActions('av', deps) as Record<string, (e: RequestEvent) => Promise<unknown>>;
	const creative = scheduleActions('creative', deps) as Record<
		string,
		(e: RequestEvent) => Promise<unknown>
	>;
	const out: Record<string, (e: RequestEvent) => Promise<unknown>> = {};
	for (const name of Object.keys(av)) {
		out[name] = async (event) => {
			const form = await event.request.clone().formData();
			const slot = form.get('slot');
			const desk =
				typeof slot === 'string'
					? cellTeam('slot', form)
					: name === 'seat'
						? cellTeam('seat', form)
						: 'av';
			if (!desk) return fail(403, { message: OTHER_DESK });
			const pick = byDesk(desk, { av: av[name], creative: creative[name] ?? av[name] });
			return pick(event);
		};
	}
	return out;
}
