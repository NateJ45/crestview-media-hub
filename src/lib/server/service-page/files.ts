// The Notes and files tab's part (slice 4, docs/SERVICE-PAGE-PLAN.md section 2 "Notes and files"):
// a note per team (yours first), then the planner's files, the readings, the series, the band's
// playlist; then the prep list. Creative's shoots are a part of their own (shoots.ts). Read only here; a leader's note and "Add a
// file" go through `files-actions.ts`. What a viewer may not see is not in the data:
//  - files and the readings need `worship.read` (a Creative-only guest learns that an order came,
//    never the file); the playlist needs `band.read` and the band switch;
//  - the prep list needs `prep.manage`; the series needs `prep.read`.
import { can, type AnyRole } from '#lib/capabilities.js';
import { sundayRefs } from '#lib/faith/sunday-refs.js';
import { seriesFor, type Series } from '#lib/prep.js';
import type {
	FilesManage,
	FilesNeed,
	FilesPart,
	PlaylistLink,
	TeamNote
} from '#lib/service-files.js';
import { PAGE_TEAM_IDS, teamLabel, yourTeams, type PageTeam } from '#lib/service-page.js';
import { bandOn, listBandServices } from '../band-rota.js';
import { playlistsFor } from '../band-setlist.js';
import { getHubSettings } from '../hub-settings.js';
import { listNeeds } from '../prep.js';
import { notesFor } from '../service-notes.js';
import { targetsOf, type OrderTarget } from '#lib/order-targets.js';
import type { FileTarget } from '#lib/worship.js';
import { addDays, servicesInRange, todayIso } from '../db.js';
import { docsOnDate, fileTargets, ownsFiles, weekOf } from '../worship-docs.js';
import { LIST_DAYS_BACK, listFileOf } from '../worship-list.js';
import { loadOrderAlerts } from '../worship-watch.js';
import type { ServiceDay, ServiceViewer } from './context.js';

/** The note column's team for a page team. */
const NOTE_TEAM = { av: 'av', band: 'worship', creative: 'creative' } as const;

/** A band service's words: a special's own name, else the Sunday service it sits beside. */
const bandTitle = (s: { name: string; kind: string }) =>
	s.name ||
	(s.kind === 'cont' ? 'Contemporary' : s.kind === 'trad' ? 'Traditional' : 'Special service');

/** What "Service" offers when a file is added here: only the services on the date. */
const fileServices = (targets: OrderTarget[]): FileTarget[] => [
	...targets
		.filter((t) => !ownsFiles(t))
		.map((t) => ({ key: t.service, title: t.title, date: t.date })),
	...fileTargets(targets)
];

/** Whether the viewer may write this team's note. The route checks the same on every write. */
export function mayEditNote(roles: readonly AnyRole[], team: PageTeam): boolean {
	return team === 'band' ? can(roles, 'band.manage') : can(roles, 'rota.edit', team);
}

export async function filesPart(
	db: D1Database,
	viewer: ServiceViewer,
	day: ServiceDay,
	seriesP: Promise<Series[]> = Promise.resolve([])
): Promise<FilesPart> {
	const roles = viewer.roles as AnyRole[];
	const mine = yourTeams(roles, []);
	const readDocs = can(roles, 'worship.read');
	const readBand = can(roles, 'band.read');
	const readPrep = can(roles, 'prep.manage');
	const manage = can(roles, 'worship.manage');

	// Everything the tab needs starts together; the band's playlists chain onto its services.
	const [settings, notes, allDocs, series, needs, alerts, range] = await Promise.all([
		getHubSettings(db),
		notesFor(
			db,
			day.rows.map((r) => r.id)
		),
		// A manager also sees the date's archived files (to bring one back).
		docsOnDate(db, day.date),
		can(roles, 'prep.read') ? seriesP : Promise.resolve([] as Series[]),
		readPrep ? listNeeds(db, day.date, day.date) : Promise.resolve([]),
		// The early warning and the services a file can be moved to: for the people who act on them.
		manage ? loadOrderAlerts(db) : Promise.resolve([]),
		manage
			? servicesInRange(db, addDays(todayIso(), -LIST_DAYS_BACK), addDays(todayIso(), 366))
			: Promise.resolve([])
	]);
	const docs = allDocs.filter((d) => d.status === 'active');

	// Notes: one row per team (and per service row when the date holds several), yours first. A
	// team with no words is drawn only for its own leader, who gets the form.
	const showBand = bandOn(settings);
	const teams = PAGE_TEAM_IDS.filter((t) => t !== 'band' || showBand);
	const notesOut: TeamNote[] = [];
	const many = day.rows.length > 1;
	for (const team of teams) {
		for (const r of day.rows) {
			const n = notes.get(`${r.id}|${NOTE_TEAM[team]}`);
			const edit = mayEditNote(roles, team);
			const words = n?.note ?? '';
			if (!words && !edit) continue;
			notesOut.push({
				key: `${r.id}|${NOTE_TEAM[team]}`,
				team,
				label: many
					? `${teamLabel(team)}, ${r.special ? r.note || 'Special service' : 'Sunday'}`
					: teamLabel(team),
				note: words,
				yours: mine.has(team),
				edit: edit ? { team: NOTE_TEAM[team], serviceId: r.id, version: n?.version ?? 0 } : null
			});
		}
	}
	notesOut.sort((a, b) => Number(b.yours) - Number(a.yours));

	// Files and readings: one read of the documents serves both.
	const targets = targetsOf(day.rows);
	const week = weekOf(docs, day.date, targets);
	const orderCame = docs.some((d) => d.kind === 'order');
	const readings: string[] = [];
	if (readDocs) {
		for (const d of docs) {
			if (d.kind !== 'order' || d.parsed?.type !== 'order') continue;
			for (const ref of sundayRefs(d.parsed)) if (!readings.includes(ref)) readings.push(ref);
		}
	}

	const playlists: PlaylistLink[] = [];
	if (showBand && readBand) {
		const needed = (await listBandServices(db, day.date, day.date)).filter((s) => s.needed);
		const urls = await playlistsFor(
			db,
			needed.map((s) => s.key)
		);
		for (const s of needed) {
			const url = urls.get(s.key);
			if (url) playlists.push({ service: bandTitle(s), url });
		}
	}

	const prep: FilesNeed[] | null = readPrep
		? needs.map((n) => ({
				id: n.id,
				what: n.what,
				from: n.from,
				service: n.service,
				status: n.status,
				dueAt: n.dueAt
			}))
		: null;

	// A manager's extras: every file of the date (archived too), the warning for this date, and the
	// services a file can be moved to. Left out of the data for everyone else.
	let manageOut: FilesManage | null = null;
	if (manage) {
		const all = fileTargets(targetsOf(range));
		const titleOf = (key: string) =>
			[...fileTargets(targets), ...all].find((t) => t.key === key)?.title ?? 'A special service';
		const mine = alerts.filter((a) => a.day === day.date);
		const alertIds = new Set(mine.flatMap((a) => (a.docId ? [a.docId] : [])));
		manageOut = {
			files: allDocs.map((d) => listFileOf(d, titleOf, alertIds)),
			alerts: mine.map((a) => ({ title: a.title, detail: a.detail, docId: a.docId ?? null })),
			targets: all
		};
	}

	const s = seriesFor(series, day.date);
	return {
		notes: notesOut,
		docs: readDocs ? week : null,
		orderCame,
		readings,
		series: s ? { title: s.title, preachers: s.preachers } : null,
		playlists,
		prep,
		canAddFile: manage,
		fileServices: manage ? fileServices(targets) : [],
		manage: manageOut,
		prepEdit: readPrep,
		// The picker the old Sunday prep page had: the Sheet's note, else the row's position.
		prepServices: readPrep
			? day.rows.map((r, i) => (r.note || `Service ${i + 1}`).slice(0, 40))
			: [],
		links: { usualOrder: can(roles, 'order.edit'), loop: can(roles, 'loop.manage') }
	};
}
