// /admin/report is the one page for the leaders' reading (step 11, part 5): the Report itself (the
// default), Rota health (`?show=health`, with a Team menu `?team=av|creative`) and the Song log
// (`?show=songs`). Each part is loaded only for the people who could open its old page, under that
// page's own guard, and only the asked part's data is read:
//   report    `report.read`                                   (the old /admin/report)
//   health    AV: `health.read`                               (the old /admin/health)
//             Creative: `requireLead(creative, health.read)`  (the old /admin/creative/health)
//   songs     `songs.manage`                                  (the old /admin/songs)
// Church staff (`viewer`) keep the report and gain nothing else; a Creative-only leader sees only
// Creative health, with no menu. Names show only where `rota.read` shows them today (the AV health
// confirm and arrivals cards). The health view's own Load or Planning switch is `?healthView=`
// (`?view=` is the report's). The actions of the old health and songs pages live here and stay
// exported from their old addresses, for a tab left open on the old build.
import { env } from 'cloudflare:workers';
import { fail, isHttpError, type RequestEvent, type ServerLoadEvent } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { arrivalsOn } from '#lib/arrivals.js';
import { creativeHealth } from '#lib/creative-health.js';
import { isDay, rangeOf, songReport, titleKey } from '#lib/licensing.js';
import {
	HEALTH_TEAMS,
	REPORT_SHOWS,
	type HealthTeam,
	type ReportShow
} from '#lib/reports-views.js';
import { arrivalBoard } from '#lib/server/arrivals.js';
import { readCreativeTeam } from '#lib/server/creative-team.js';
import { addDays, listPeople, listTraining, servicesInRange, todayIso } from '#lib/server/db.js';
import { requireCan, requireLead } from '#lib/server/guards.js';
import {
	archiveUse,
	listSongs,
	logUse,
	restoreUse,
	setSongArchived,
	songSuggestions,
	updateSong,
	usesBetween
} from '#lib/server/licensing.js';
import { reach } from '#lib/server/push.js';
import { overviewOnce } from '#lib/server/rail.js';
import { reportData } from '#lib/server/report-data.js';
import {
	addDecision,
	archiveDecision,
	healthData,
	listDecisions,
	parseDecision,
	parseGoal,
	saveGoal,
	updateDecision
} from '#lib/server/rota-health.js';
import { topMisses } from '#lib/server/search-misses.js';

type Event = Pick<ServerLoadEvent, 'url' | 'locals' | 'depends'>;

/** True when the guard lets the person through; a refusal is false, anything else is rethrown. */
function passes(guard: () => unknown): boolean {
	try {
		guard();
		return true;
	} catch (e) {
		if (isHttpError(e)) return false;
		throw e;
	}
}

/** What this person may open, each part under its old page's own guard. */
export function reportsMayFor(locals: App.Locals, url: URL) {
	const report = passes(() => requireCan(locals, 'report.read', url));
	const av = passes(() => requireCan(locals, 'health.read', url));
	const creative = passes(() => requireLead(locals, 'creative', url, 'health.read'));
	const songs = passes(() => requireCan(locals, 'songs.manage', url));
	return { report, av, creative, songs };
}

// ---- Loads ----

async function reportPart(locals: App.Locals) {
	void locals;
	const today = todayIso();
	// Searches that found nothing in the last 90 days: words and counts only (search-misses.ts).
	const [report, misses, phones] = await Promise.all([
		reportData(env.DB, today),
		topMisses(env.DB, addDays(today, -89)),
		reach(env.DB)
	]);
	// Phones: counts only, never who.
	return { ...report, misses, reach: phones };
}

/** The AV rota health: each person's load for a year, the bench, the goal and the decisions. */
async function avHealthPart(locals: App.Locals, url: URL) {
	const year = Number(url.searchParams.get('year')) || undefined;
	const today = todayIso();
	const mayRota = can(locals.roles, 'rota.read');
	const [health, decisions, confirm, arrivals] = await Promise.all([
		healthData(env.DB, today, year),
		listDecisions(env.DB),
		// "Who has confirmed" and "Here at the booth" are facts about the team (docs/DESIGN.md "Coordinator overview").
		mayRota
			? overviewOnce(locals, env.DB, today)
					.then((o) => o.confirmCard)
					.catch(() => null)
			: null,
		mayRota && arrivalsOn(env) ? arrivalBoard(env.DB, today).catch(() => null) : null
	]);
	return { ...health, decisions, confirm, arrivals };
}

/** The Creative rota health: Photo and Video over the last 52 weeks; read only. */
async function creativeHealthPart() {
	const today = todayIso();
	const since = addDays(today, -364);
	const [services, people, training] = await Promise.all([
		servicesInRange(env.DB, since, addDays(today, 8 * 7 - 1)),
		listPeople(env.DB),
		listTraining(env.DB)
	]);
	// The one Creative team list, as the picker and People read it.
	const team = await readCreativeTeam(env.DB, today, { people, training });
	return creativeHealth(services, people, training, today, since, new Set(team.rota));
}

async function songsPart(url: URL) {
	const today = todayIso();
	const { from, to } = rangeOf(url, today);
	const [songs, uses, suggestions] = await Promise.all([
		listSongs(env.DB),
		usesBetween(env.DB, from, to),
		songSuggestions(env.DB, from, to)
	]);
	const report = songReport(songs, uses, from, to);
	const byId = new Map(songs.map((s) => [s.id, s]));
	return {
		today,
		from,
		to,
		songs: songs.filter((s) => !s.archivedAt),
		archived: songs.filter((s) => s.archivedAt),
		report,
		uses: [...uses].reverse().map((u) => ({ ...u, title: byId.get(u.songId)?.title ?? '' })),
		suggestions
	};
}

export async function reportsLoad(event: Event) {
	const { url, locals, depends } = event;
	depends('rota:data');
	const may = reportsMayFor(locals, url);
	const teams = HEALTH_TEAMS.filter((t) => (t === 'av' ? may.av : may.creative));
	const shows = REPORT_SHOWS.filter((s) =>
		s === 'report' ? may.report : s === 'health' ? teams.length > 0 : may.songs
	);
	// Nothing at all: the old page's own refusal.
	if (!shows.length) requireCan(locals, 'report.read', url);
	const askedShow = url.searchParams.get('show');
	let show: ReportShow = shows[0];
	if (askedShow && (REPORT_SHOWS as readonly string[]).includes(askedShow)) {
		if (shows.includes(askedShow as ReportShow)) show = askedShow as ReportShow;
		else if (shows.length > 1) {
			// The old page's refusal for that part.
			if (askedShow === 'health') requireCan(locals, 'health.read', url);
			else if (askedShow === 'songs') requireCan(locals, 'songs.manage', url);
			else requireCan(locals, 'report.read', url);
		}
	}
	let team: HealthTeam = teams[0] ?? 'av';
	const askedTeam = url.searchParams.get('team');
	if (show === 'health' && askedTeam && (HEALTH_TEAMS as readonly string[]).includes(askedTeam)) {
		if (teams.includes(askedTeam as HealthTeam)) team = askedTeam as HealthTeam;
		else if (shows.length > 1 || teams.length > 1) {
			if (askedTeam === 'creative') requireLead(locals, 'creative', url, 'health.read');
			else requireCan(locals, 'health.read', url);
		}
	}
	const base = { shows, teams, team };
	if (show === 'songs') return { ...base, show: 'songs' as const, songs: await songsPart(url) };
	if (show === 'health') {
		return team === 'creative'
			? {
					...base,
					team: 'creative' as const,
					show: 'health' as const,
					creativeHealth: await creativeHealthPart()
				}
			: {
					...base,
					team: 'av' as const,
					show: 'health' as const,
					health: await avHealthPart(locals, url)
				};
	}
	return { ...base, show: 'report' as const, ...(await reportPart(locals)) };
}

// ---- Actions (layout loads do not guard form actions, so each one checks the capability itself) ----

export const healthActions = {
	goal: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'health.read', url);
		const parsed = parseGoal(await request.formData());
		if ('problem' in parsed) return fail(400, { form: 'goal', ...parsed });
		const r = await saveGoal(env.DB, parsed.goal, rota);
		if (!r.ok) return fail(409, { form: 'goal', problem: 'That did not save. Try again.' });
		return { form: 'goal', message: 'Goal saved.' };
	},
	decision: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'health.read', url);
		const f = await request.formData();
		const id = String(f.get('id') ?? '');
		const parsed = parseDecision(f);
		if ('problem' in parsed) return fail(400, { form: 'decision', id, ...parsed });
		const r = id
			? await updateDecision(env.DB, id, parsed, rota)
			: await addDecision(env.DB, parsed, rota);
		if (!r.ok) return fail(409, { form: 'decision', id, problem: 'That did not save. Try again.' });
		return { form: 'decision', id, message: id ? 'Decision updated.' : 'Decision added.' };
	},
	archiveDecision: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'health.read', url);
		const id = String((await request.formData()).get('id') ?? '');
		const r = await archiveDecision(env.DB, id, rota);
		if (!r.ok)
			return fail(404, { form: 'decision', id, problem: 'That decision is not there any more.' });
		return { form: 'decision', id, message: 'Decision archived.' };
	}
};

const GONE = 'That is not there any more. Reload the page.';

export const songsActions = {
	// A song typed by a leader, or a pick from the song list, with how it was shared.
	log: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'songs.manage', url);
		const f = await request.formData();
		const field = (k: string) => String(f.get(k) ?? '');
		const r = await logUse(env.DB, rota, {
			title: field('title'),
			writers: field('writers'),
			ccli: field('ccli'),
			covered: field('covered') || 'unchecked',
			date: field('date'),
			service: field('service'),
			streamed: f.get('streamed') === 'on',
			recorded: f.get('recorded') === 'on'
		});
		if (r.ok) return { message: 'Logged.' };
		if ('problems' in r) return fail(400, { problems: r.problems });
		return fail(400, { problems: {}, message: r.message });
	},
	// One press on a song the order of worship printed. Only a title, day and service that are
	// really in the current suggestions are accepted: the page never posts a made-up song.
	suggest: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'songs.manage', url);
		const f = await request.formData();
		const field = (k: string) => String(f.get(k) ?? '');
		const date = field('date');
		const service = field('service');
		const key = titleKey(field('title'));
		if (!isDay(date)) return fail(400, { message: GONE });
		const real = (await songSuggestions(env.DB, date, date)).find(
			(s) => s.service === service && titleKey(s.title) === key
		);
		if (!real) return fail(404, { message: GONE });
		const r = await logUse(env.DB, rota, {
			title: real.title,
			writers: '',
			ccli: '',
			covered: 'unchecked',
			date,
			service,
			streamed: f.get('streamed') === 'on',
			recorded: f.get('recorded') === 'on',
			source: real.source
		});
		return r.ok ? { message: 'Added to the log.' } : fail(400, { message: GONE });
	},
	saveSong: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'songs.manage', url);
		const f = await request.formData();
		const field = (k: string) => String(f.get(k) ?? '');
		const r = await updateSong(env.DB, rota, field('id'), {
			title: field('title'),
			writers: field('writers'),
			ccli: field('ccli'),
			covered: field('covered')
		});
		if (r.ok) return { message: 'Saved.' };
		if ('missing' in r) return fail(404, { message: GONE });
		return fail(400, { problems: r.problems });
	},
	archiveSong: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'songs.manage', url);
		const id = String((await request.formData()).get('id') ?? '');
		return (await setSongArchived(env.DB, rota, id, true))
			? { message: 'Archived. What was sung with it still counts in the report.' }
			: fail(404, { message: GONE });
	},
	unarchiveSong: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'songs.manage', url);
		const id = String((await request.formData()).get('id') ?? '');
		return (await setSongArchived(env.DB, rota, id, false))
			? { message: 'Back on the song list.' }
			: fail(409, { message: 'Another song already has that title, so it could not come back.' });
	},
	removeUse: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'songs.manage', url);
		const id = String((await request.formData()).get('id') ?? '');
		return (await archiveUse(env.DB, rota, id))
			? { message: 'Taken off the log.' }
			: fail(404, { message: GONE });
	},
	restoreUse: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'songs.manage', url);
		const id = String((await request.formData()).get('id') ?? '');
		return (await restoreUse(env.DB, rota, id))
			? { message: 'Back on the log.' }
			: fail(404, { message: GONE });
	}
};

export const reportsActions = { ...healthActions, ...songsActions };
