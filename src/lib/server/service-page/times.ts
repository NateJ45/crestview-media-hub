// The Times tab's part (slice 3, docs/SERVICE-PAGE-PLAN.md section 2 "Times"): the services with
// their rooms, the band's rehearsal and run order, and "Be there by", one row per team. Read only
// here; a leader's change goes through `times-actions.ts`. The rehearsal and its run order need
// `band.read`; the band's call time is read from `band_services`, the other teams' from
// `service_notes`. The booth lamps and clock stay off this page.
import { can, type AnyRole } from '#lib/capabilities.js';
import { roomFor, serviceName } from '#lib/catalog.js';
import { dayWords, timeWords } from '#lib/band-rehearsal.js';
import {
	callTimeValue,
	callTimeWords,
	type CallTimeRow,
	type TimeRehearsal,
	type TimeService,
	type TimesPart
} from '#lib/service-times.js';
import { teamLabel } from '#lib/service-page.js';
import { servicesOn, specialRoom } from '#lib/slots.js';
import { serviceTime, withAmPm } from '#lib/team.js';
import { bandOn, listBandServices } from '../band-rota.js';
import { rehearsalsFor, type RehearsalView } from '../band-rehearsal.js';
import { getMeta } from '../db.js';
import { getHubSettings } from '../hub-settings.js';
import { notesFor } from '../service-notes.js';
import { bandPart, bandTitle } from './band-times.js';
import type { ServiceDay, ServiceViewer } from './context.js';

/** "9:00 am" or "11:30 pm" to minutes after midnight, for ordering. */
export function minutes(words: string | null): number {
	const m = words ? /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec(words.trim()) : null;
	if (!m) return 24 * 60;
	return (Number(m[1]) % 12) * 60 + Number(m[2]) + (/pm/i.test(m[3] ?? '') ? 12 * 60 : 0);
}

export async function timesPart(
	db: D1Database,
	viewer: ServiceViewer,
	day: ServiceDay,
	/** The server secret that keys the band section's "not on the band yet" picks; absent, there are none. */
	opts: { bandSalt?: string } = {}
): Promise<TimesPart> {
	const roles = viewer.roles as AnyRole[];
	const [meta, settings] = await Promise.all([getMeta(db), getHubSettings(db)]);
	const band = bandOn(settings);
	const bandServices = band ? await listBandServices(db, day.date, day.date) : [];
	const needed = bandServices.filter((s) => s.needed);
	const [notes, rehearsals] = await Promise.all([
		notesFor(
			db,
			day.rows.map((r) => r.id)
		),
		band && can(roles, 'band.read') && needed.length
			? rehearsalsFor(
					db,
					needed.map((s) => s.key)
				)
			: new Map<string, RehearsalView>()
	]);

	const services: TimeService[] = [];
	for (const row of day.rows) {
		if (row.special) {
			services.push({
				id: `${row.id}:special`,
				title: row.note || 'Special service',
				time: null,
				room: specialRoom(row)
			});
			continue;
		}
		for (const name of servicesOn(row.slots, row.date)) {
			const t = serviceTime(meta?.setup ?? null, name, row.date, false);
			services.push({
				id: `${row.id}:${name}`,
				title: serviceName(name, row.date),
				time: t ? withAmPm(t) : null,
				room: roomFor(name, row)
			});
		}
	}
	services.sort((a, b) => minutes(a.time) - minutes(b.time));

	const runs: TimeRehearsal[] = [];
	for (const s of needed) {
		const v = rehearsals.get(s.key);
		if (!v) continue;
		runs.push({
			service: bandTitle(s),
			day: dayWords(v.rehearsal.date),
			time: v.rehearsal.time ? timeWords(v.rehearsal.time) : '',
			place: v.rehearsal.place,
			note: v.rehearsal.note,
			run: v.items.map((i) => i.title)
		});
	}

	// One row per team; a team with several rows of its own (a special service on the date, or a
	// band service for each of the two services) says which in its label.
	const callTimes: CallTimeRow[] = [];
	const rowTitle = (r: (typeof day.rows)[number]) => (r.special ? r.note || 'Special service' : '');
	for (const team of ['av', 'creative'] as const) {
		const mayEdit = can(roles, 'rota.edit', team);
		for (const r of day.rows) {
			const n = notes.get(`${r.id}|${team}`);
			const many = day.rows.length > 1;
			callTimes.push({
				key: `${r.id}|${team}`,
				team,
				label: many ? `${teamLabel(team)}, ${rowTitle(r) || 'Sunday'}` : teamLabel(team),
				words: callTimeWords(n?.callTime ?? ''),
				value: callTimeValue(n?.callTime ?? ''),
				edit: mayEdit ? { kind: 'notes', team, serviceId: r.id, version: n?.version ?? 0 } : null
			});
		}
	}
	const mayBand = can(roles, 'band.manage');
	for (const s of needed)
		callTimes.push({
			key: s.key,
			team: 'band',
			label: needed.length > 1 ? `${teamLabel('band')}, ${bandTitle(s)}` : teamLabel('band'),
			words: callTimeWords(s.callTime),
			value: callTimeValue(s.callTime),
			edit: mayBand ? { kind: 'band', serviceKey: s.key, version: s.version } : null
		});
	const order = { av: 0, band: 1, creative: 2 };
	callTimes.sort((a, b) => order[a.team] - order[b.team]);
	const bandSection = band
		? await bandPart(db, viewer, day, bandServices, rehearsals, opts.bandSalt)
		: undefined;
	return { services, rehearsals: runs, callTimes, ...(bandSection ? { band: bandSection } : {}) };
}
