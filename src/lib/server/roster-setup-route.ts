// Form actions for /admin/roster and /admin/setup. Layout loads do not guard form actions in
// SvelteKit, so each action checks its capability again before anything reaches the Sheet.
import { fail } from '@sveltejs/kit';
import { can, mayLead, type Capability } from '#lib/capabilities.js';
import { onSundayRota } from '#lib/catalog.js';
import { slotTeam } from '#lib/rota-teams.js';
import { addedJobTeams, hasJobList } from '#lib/team-reach.js';
import { addedTeamPeople } from './added-team-people.js';
import { byDesk } from '#lib/team-pick.js';
import { audit } from './db.js';
import { callAction } from './sheet.js';
import { joinedFrom } from './enquiry-board.js';
import { requireCan, requireShared } from './guards.js';
import { openFutureJobs } from './leaving.js';
import {
	runAddPerson,
	runAddSpecial,
	runJob,
	runPersonEdit,
	runPlace,
	runAddService,
	runPutBack,
	runRetireService,
	runSpecialOff,
	runStopRepeat,
	bandChanged,
	runServiceType,
	runSpecialBand,
	runSetupEdit,
	typeCounts,
	type RosterDeps,
	type RosterOutcome
} from './roster-setup.js';

interface ActionEvent {
	request: Request;
	locals: App.Locals;
	url: URL;
}

type Run = (form: FormData, by: string, deps: RosterDeps) => Promise<RosterOutcome>;

function make(cap: Capability, run: Run, deps: (rota: string) => RosterDeps, team?: string) {
	return async ({ request, locals, url }: ActionEvent) => {
		const { rota } = requireCan(locals, cap, url, team);
		const outcome = await run(await request.formData(), rota, deps(rota));
		if (!outcome.ok) {
			const { status, ...data } = outcome;
			return fail(status, data);
		}
		return outcome;
	};
}

/**
 * The AV Roster's person sheet. Roster S "Creative rota" is the Creative desk's
 * (docs/CREATIVE-SPLIT-PLAN.md step 2): a change to it here needs a lead of Creative too.
 */
function avPerson(deps: (rota: string) => RosterDeps) {
	return async ({ request, locals, url }: ActionEvent) => {
		const { rota } = requireCan(locals, 'roster.edit', url);
		const form = await request.formData();
		const changesCreative =
			form.has('creativeRota') &&
			String(form.get('creativeRota') ?? '').trim() !==
				String(form.get('expected_creativeRota') ?? '').trim();
		if (changesCreative && !mayLead(locals, 'creative'))
			return fail(403, {
				message: "The Creative rota is changed on the Creative team's Leaders desk.",
				field: 'creativeRota'
			});
		const d = deps(rota);
		const outcome = await runPersonEdit(form, rota, d);
		if (!outcome.ok) {
			const { status, ...data } = outcome;
			return fail(status, data);
		}
		// "Open these for cover" (leaving.ts), ticked in the same sheet, after the Roster change
		// is saved. What to open is worked out here, never read from the form.
		const after = leavingAfter(form);
		if (after === null || !form.has('openJobs')) return outcome;
		const r = await openFutureJobs(d, rota, String(form.get('name') ?? ''), {
			after,
			mayOpen: (slot) => slotTeam(slot) === 'av' || can(locals.roles, 'rota.edit', slotTeam(slot))
		});
		const jobs = (n: number) => `${n} ${n === 1 ? 'job' : 'jobs'}`;
		const said = [
			r.opened ? `${jobs(r.opened)} now open for cover.` : '',
			r.failed ? `${jobs(r.failed)} could not be opened: check the Schedule.` : ''
		];
		return { ...outcome, message: [outcome.message, ...said].filter(Boolean).join(' ') };
	};
}

/**
 * The day after which this save leaves their jobs without them: '' (every job from today) when
 * they are set Not on rota, their last Sunday when one is set, else null (they are not leaving).
 */
function leavingAfter(form: FormData): string | null {
	const changed = (k: string) =>
		form.has(k) &&
		String(form.get(k) ?? '').trim() !== String(form.get(`expected_${k}`) ?? '').trim();
	if (changed('status') && form.get('status') === 'Not on rota') return '';
	const until = String(form.get('until') ?? '').trim();
	return changed('until') && until ? until : null;
}

/** "Add person" on AV. Opened from a sign-up, that sign-up says Joined in the same press. */
function addPerson(deps: (rota: string) => RosterDeps) {
	return async ({ request, locals, url }: ActionEvent) => {
		const { rota } = requireCan(locals, 'roster.edit', url);
		const form = await request.formData();
		const outcome = await runAddPerson(form, rota, deps(rota), true);
		if (!outcome.ok) {
			const { status, ...data } = outcome;
			return fail(status, data);
		}
		// They are added whatever happens here, so a sign-up that did not move never says they are not.
		const joined = await joinedFrom(locals.roles, form.get('enquiry'), rota).catch(() => false);
		return joined
			? { ...outcome, message: `${outcome.message} Their sign-up says Joined.` }
			: outcome;
	};
}

export const rosterActions = (deps: (rota: string) => RosterDeps) => ({
	person: avPerson(deps),
	add: addPerson(deps)
});

/** Rota setup > Jobs: the capability is the team's own, and the write checks the job is theirs. */
/** The team whose leaders change this team's job list, or null for a team that has none (refused, never AV's). */
const jobsTeam = (team: string): string | null => (hasJobList(team) ? team : null);

/**
 * The capability for a job's marks. Worship's marks have always asked for the AV one (kept as it
 * was); a team added in the hub asks for its own; any other is refused.
 */
const MARKS_TEAM: Record<string, string> = { av: 'av', creative: 'creative', worship: 'av' };
const marksTeam = (team: string): string | null =>
	Object.hasOwn(MARKS_TEAM, team) ? MARKS_TEAM[team] : jobsTeam(team);

export const jobActions = (deps: (rota: string) => RosterDeps) => ({
	job: async ({ request, locals, url }: ActionEvent) => {
		const form = await request.formData();
		const team = String(form.get('team') ?? '');
		const who = jobsTeam(team);
		if (!who) return fail(400, { message: 'That team has no job list.' });
		const { rota } = requireCan(locals, 'jobs.manage', url, who);
		const outcome = await runJob(form, rota, deps(rota));
		if (!outcome.ok) {
			const { status, ...data } = outcome;
			return fail(status, data);
		}
		return outcome;
	},
	/** Who can do a job added in the hub: each changed mark, with the mark it was opened with. */
	marks: async ({ request, locals, url }: ActionEvent) => {
		const form = await request.formData();
		const team = String(form.get('team') ?? '');
		const who = marksTeam(team);
		if (!who) return fail(400, { message: 'That team has no job list.' });
		const { rota } = requireCan(locals, 'jobs.manage', url, who);
		const job = String(form.get('job') ?? '');
		const d = deps(rota);
		const known = await d.db
			.prepare(`SELECT team FROM jobs WHERE key = ?`)
			.bind(job)
			.first<{ team: string }>();
		// The six rota jobs keep their marks on the training board.
		if (known?.team !== team || onSundayRota(job))
			return fail(400, { message: 'That job is not marked here.' });
		// A team added in the hub marks its own people only (its Roles members on the Roster).
		const own = addedJobTeams().includes(team)
			? new Set((await addedTeamPeople(d.db, [team]))[team])
			: null;
		for (const raw of form.getAll('mark').slice(0, 200)) {
			let mark: unknown;
			try {
				mark = JSON.parse(String(raw));
			} catch {
				continue;
			}
			if (!Array.isArray(mark) || mark.length !== 3) continue;
			const [name, expected, value] = mark.map(String);
			if (own && !own.has(name))
				return fail(400, { message: 'Add them to your team first, on Your team.' });
			const res = await callAction(d.env, {
				action: 'setTraining',
				by: rota,
				job: job as 'sound',
				name,
				value,
				expected
			});
			if (!res.ok)
				return fail(res.reason === 'stale' ? 409 : 400, {
					message:
						res.reason === 'stale'
							? `Someone changed ${name} while you were choosing. Close and open it again.`
							: `${name} did not save.`
				});
			await audit(d.db, rota, 'setTraining', { job, name });
		}
		return { ok: true, message: 'Saved.' };
	}
});

/**
 * A service type's sheet: the shared words are any leader's; each team's numbers need that team's
 * capability too, checked before anything is saved.
 */
function serviceTypeSheet(deps: (rota: string) => RosterDeps) {
	return async ({ request, locals, url }: ActionEvent) => {
		const { rota } = requireShared(locals, 'services.edit', url);
		const form = await request.formData();
		for (const team of ['av', 'creative'] as const) {
			const changed = Object.keys(typeCounts(form, team).counts).length;
			if (changed && !can(locals.roles, 'jobs.manage', team)) {
				const who = byDesk(team, { av: 'AV', creative: 'Creative' });
				return fail(403, { message: `${who} leaders change these.`, field: undefined });
			}
		}
		if (bandChanged(form) && !can(locals.roles, 'jobs.manage', 'worship')) {
			return fail(403, { message: 'Worship leaders change these.', field: undefined });
		}
		const outcome = await runServiceType(form, rota, deps(rota));
		if (!outcome.ok) {
			const { status, ...data } = outcome;
			return fail(status, data);
		}
		return outcome;
	};
}

/**
 * A sheet that sets a new date's numbers (a new service, a special): any leader, with the
 * capability of each team whose jobs the form numbers. The team is the job's own, never the
 * field's word for it.
 */
function countedSheet(run: Run, deps: (rota: string) => RosterDeps) {
	return async ({ request, locals, url }: ActionEvent) => {
		const { rota } = requireShared(locals, 'services.edit', url);
		const form = await request.formData();
		const numbered = [...form.keys()].flatMap(
			(k) => /^need_(?:av|creative)_(.+)$/.exec(k)?.[1] ?? []
		);
		const d = deps(rota);
		if (numbered.length) {
			const { results } = await d.db
				.prepare(`SELECT key, team FROM jobs`)
				.all<{ key: string; team: string }>();
			for (const team of ['av', 'creative'] as const) {
				const counted = results.some((j) => j.team === team && numbered.includes(j.key));
				if (counted && !can(locals.roles, 'jobs.manage', team)) {
					const who = byDesk(team, { av: 'AV', creative: 'Creative' });
					return fail(403, { message: `${who} leaders change these.`, field: undefined });
				}
			}
		}
		const outcome = await run(form, rota, d);
		if (!outcome.ok) {
			const { status, ...data } = outcome;
			return fail(status, data);
		}
		return outcome;
	};
}

/** "Put back" on one date: any leader, for the teams whose numbers they keep. */
function putBackRow(deps: (rota: string) => RosterDeps) {
	return async ({ request, locals, url }: ActionEvent) => {
		const { rota } = requireShared(locals, 'services.edit', url);
		const teams = (['av', 'creative', 'worship'] as const).filter((t) =>
			can(locals.roles, 'jobs.manage', t)
		);
		const outcome = await runPutBack(await request.formData(), rota, deps(rota), teams);
		if (!outcome.ok) {
			const { status, ...data } = outcome;
			return fail(status, data);
		}
		return outcome;
	};
}

/** An action on something every team shares: never a leader of a hub-added team only (team-reach.ts). */
function shared(run: Run, deps: (rota: string) => RosterDeps) {
	const act = make('services.edit', run, deps);
	return async (event: ActionEvent) => {
		requireShared(event.locals, 'services.edit', event.url);
		return act(event);
	};
}

export const setupActions = (deps: (rota: string) => RosterDeps) => ({
	setup: make('setup.edit', runSetupEdit, deps),
	// Shared by every team (docs/FLEXIBLE-SERVICES-PLAN.md decision 3): any leader.
	special: countedSheet(runAddSpecial, deps),
	service: serviceTypeSheet(deps),
	addService: countedSheet(runAddService, deps),
	serviceState: shared(runRetireService, deps),
	putBack: putBackRow(deps),
	specialBand: make('jobs.manage', runSpecialBand, deps, 'worship'),
	repeatStop: shared(runStopRepeat, deps),
	specialOff: shared(runSpecialOff, deps),
	place: shared(runPlace, deps)
});
