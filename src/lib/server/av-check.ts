// The Schedule check, step A3 (docs/ROTA-MASTER-PLAN.md section 3a, docs/REFERENCE.md "AV rota in
// the hub"): every place the rota Sheet and the hub's `av_*` tables (av-rota.ts) disagree, field by
// field, for the "Sheet and hub" page. Read only: it never writes, never settles, and never touches
// the mirror. `compareAv` in av-rota.ts keeps the counts the pull stores; this lists the same
// differences one by one (av-check.spec.ts proves the two agree, so keep the rows below in step
// with av-rota.ts's AREAS). Names are rota names; an email, a guardian or a full name is never
// shown, only that it differs.
import { SERVICE_SLOT_KEYS, SLOT_COLUMNS, type Snapshot } from '#lib/rota-types.js';
import { AV_AREAS, type AvArea, type AvCounts } from './av-rota.js';

type Row = Record<string, string>;

/** Schedule H as one cell, the way step A2 stores it (migration 0195). */
const awayText = (names: readonly string[] | null | undefined) =>
	[...new Set((names ?? []).map((n) => n.trim()).filter(Boolean))].sort().join(', ');

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const AV_JOBS = ['camera', 'sound', 'pro', 'stream'] as const;

interface Area {
	table: string;
	keys: string[];
	fields: string[];
	rows: (snap: Snapshot) => Row[];
}

/** The same rows, keys and fields as av-rota.ts's AREAS (the spec checks the counts match). */
const AREAS: Record<AvArea, Area> = {
	sundays: {
		table: 'av_sundays',
		keys: ['service_id'],
		fields: [
			'date',
			'special',
			'note',
			...SERVICE_SLOT_KEYS.map((k) => SLOT_COLUMNS[k]),
			'standby',
			'learning',
			'away'
		],
		rows: (snap) =>
			snap.services.map((s) => ({
				service_id: s.id,
				date: s.date,
				special: s.special ? '1' : '0',
				note: text(s.note),
				...Object.fromEntries(SERVICE_SLOT_KEYS.map((k) => [SLOT_COLUMNS[k], text(s.slots?.[k])])),
				standby: text(s.standby),
				learning: text(s.learning),
				away: awayText(s.away)
			}))
	},
	people: {
		table: 'av_people',
		keys: ['rota'],
		fields: [
			'full',
			'status',
			'until',
			'email',
			'services',
			'max_per_month',
			'best',
			'pref_never',
			'pref_not_running',
			'pref_with',
			'pref_not_with',
			'pref_fav',
			'guardian'
		],
		rows: (snap) =>
			snap.people.map((p) => ({
				rota: p.rota,
				full: text(p.full),
				status: text(p.status),
				until: text(p.until),
				email: text(p.email),
				services: text(p.services),
				max_per_month: text(p.maxPerMonth),
				best: text(p.best),
				pref_never: text(p.prefs?.never),
				pref_not_running: text(p.prefs?.notRunning),
				pref_with: text(p.prefs?.with),
				pref_not_with: text(p.prefs?.notWith),
				pref_fav: text(p.prefs?.fav),
				guardian: text(p.guardian)
			}))
	},
	training: {
		table: 'av_training',
		keys: ['name', 'job'],
		fields: ['value'],
		rows: (snap) =>
			(snap.training ?? []).flatMap((t) =>
				AV_JOBS.map((job) => ({ name: t.name, job, value: text(t[job]) }))
			)
	},
	setup: {
		table: 'av_setup',
		keys: ['key'],
		fields: ['value'],
		rows: (snap) => [
			...(snap.setup.services ?? []).flatMap((s, i) => [
				{ key: `service${i + 1}Name`, value: text(s.name) },
				{ key: `service${i + 1}Short`, value: text(s.short) },
				{ key: `service${i + 1}Before`, value: text(s.before) },
				{ key: `service${i + 1}After`, value: text(s.after) }
			]),
			{ key: 'swapDate', value: text(snap.setup.swapDate) }
		]
	},
	specials: {
		table: 'av_specials',
		keys: ['service', 'when_text'],
		fields: ['times'],
		rows: (snap) =>
			(snap.setup.specials ?? []).map((s) => ({
				service: s.service,
				when_text: s.when,
				times: text(s.times)
			}))
	}
};

/** Shown only as "differs": never the value. */
const HIDDEN = new Set(['email', 'guardian', 'full']);

/** Plain words for each field (Roster, Training, Setup and specials). */
const FIELD_WORDS: Record<string, string> = {
	date: 'Date',
	special: 'Special service',
	note: 'Note',
	trad_stream: 'Stream, Traditional',
	trad_sound: 'Sound, Traditional',
	trad_pro: 'ProPresenter, Traditional',
	trad_camera: 'Camera, Traditional',
	cont_sound: 'Sound, Contemporary',
	cont_pro: 'ProPresenter, Contemporary',
	standby: 'Standby',
	learning: 'Learning',
	away: 'Away',
	full: 'Full name',
	status: 'On rota status',
	until: 'Status until',
	email: 'Email',
	services: 'Services',
	max_per_month: 'Most a month',
	best: 'Best job',
	pref_never: 'Never weeks',
	pref_not_running: 'Not two weeks running',
	pref_with: 'Likes serving with',
	pref_not_with: 'Rather not serve with',
	pref_fav: 'Favourite job',
	guardian: 'Guardian',
	value: 'Value',
	times: 'Times'
};

const JOB_WORDS: Record<string, string> = {
	camera: 'Camera',
	sound: 'Sound',
	pro: 'ProPresenter',
	stream: 'Stream'
};

export interface AvDiff {
	area: AvArea;
	/** A Sunday's date (for the page to word), else ''. */
	date: string;
	/** Whose or which row: a rota name, a Setup key, a special service. Never an email. */
	row: string;
	/** What differs: a job, a field, or "The whole row". */
	field: string;
	/** The Sheet's value and the hub's, '' for blank; '(differs)' stands in for a hidden value. */
	sheet: string;
	hub: string;
	/** Only one side has the row. */
	missing?: 'hub' | 'sheet';
}

const keyOf = (a: Area, row: Record<string, unknown>) =>
	JSON.stringify(a.keys.map((k) => text(row[k])));

/** The Training tab names people in full: show the Roster's rota name, else the first name. */
function shortName(names: Map<string, string>, full: string): string {
	return names.get(full) ?? full.trim().split(/\s+/)[0] ?? '';
}

function rowWords(area: AvArea, row: Record<string, unknown>, names: Map<string, string>): string {
	if (area === 'training')
		return `${shortName(names, text(row.name))}, ${JOB_WORDS[text(row.job)] ?? text(row.job)}`;
	if (area === 'specials') return `${text(row.service)}, ${text(row.when_text)}`;
	if (area === 'setup') return text(row.key);
	if (area === 'people') return text(row.rota);
	return '';
}

function fieldWords(area: AvArea, field: string): string {
	if (area === 'training') return 'Training';
	if (area === 'setup') return 'Setup';
	return FIELD_WORDS[field] ?? field;
}

/**
 * Every difference between the snapshot (the Sheet) and the hub's tables, area by area, Sundays
 * by date. The same rule as `compareAv`: one for each differing field, one for each row only one
 * side has (archived hub rows count as absent). Never writes.
 */
export async function avDifferences(db: D1Database, snap: Snapshot): Promise<AvDiff[]> {
	const results = await db.batch(
		AV_AREAS.map((area) =>
			db.prepare(`SELECT * FROM ${AREAS[area].table} WHERE archived_at IS NULL`)
		)
	);
	const names = new Map(snap.people.map((p) => [text(p.full), p.rota]));
	const out: AvDiff[] = [];
	AV_AREAS.forEach((area, i) => {
		const a = AREAS[area];
		const hub = new Map(
			(results[i].results as Record<string, unknown>[]).map((r) => [keyOf(a, r), r])
		);
		const sheet = new Map<string, Row>();
		for (const r of a.rows(snap)) if (!sheet.has(keyOf(a, r))) sheet.set(keyOf(a, r), r);
		const found: AvDiff[] = [];
		const dateOf = (r: Record<string, unknown>) => (area === 'sundays' ? text(r.date) : '');
		for (const [key, row] of sheet) {
			const h = hub.get(key);
			if (!h) {
				found.push({
					area,
					date: dateOf(row),
					row: rowWords(area, row, names),
					field: 'The whole row',
					sheet: 'There',
					hub: 'Not there',
					missing: 'hub'
				});
				continue;
			}
			for (const f of a.fields) {
				// A column a later migration adds (Schedule H, `away`) counts once the table has it,
				// as compareAv does from then on.
				if (!(f in h)) continue;
				const was = text(h[f]);
				if (was === row[f]) continue;
				const hide = HIDDEN.has(f);
				found.push({
					area,
					date: dateOf(row),
					row: rowWords(area, row, names),
					field: fieldWords(area, f),
					sheet: hide ? '(differs)' : row[f],
					hub: hide ? '(differs)' : was
				});
			}
		}
		for (const [key, h] of hub) {
			if (sheet.has(key)) continue;
			found.push({
				area,
				date: dateOf(h),
				row: rowWords(area, h, names),
				field: 'The whole row',
				sheet: 'Not there',
				hub: 'There',
				missing: 'sheet'
			});
		}
		if (area === 'sundays') found.sort((x, y) => x.date.localeCompare(y.date));
		out.push(...found);
	});
	return out;
}

/** The differences counted per area, the shape `compareAv` returns. */
export function countDiffs(diffs: AvDiff[]): AvCounts {
	const counts = Object.fromEntries(AV_AREAS.map((a) => [a, 0])) as AvCounts;
	for (const d of diffs) counts[d.area]++;
	return counts;
}
