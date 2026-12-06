// The cable schedule and the parts list for a plan (docs/BOOTH-MAP-PLAN.md, Phase 4). Pure: they
// read a map and return rows and words. No price, cost or person's name appears anywhere here.
import { GEAR_KIND_WORDS } from './gear.js';
import {
	LINE_KINDS,
	LINE_KIND_INFO,
	STATUS_WORD,
	boxName,
	type LineKind,
	type MapBox,
	type MapLine,
	type ViewBox
} from './gear-map.js';

export interface CableRow {
	id: string;
	tag: string;
	from: string;
	fromPort: string;
	to: string;
	toPort: string;
	kind: LineKind;
	kindWord: string;
	label: string;
	channels: number;
	status: string;
	display: string;
}

const naturalTag = (a: string, b: string) =>
	a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });

/** Every line as one row, by kind and then tag (so "Audio 2" comes before "Audio 10"). */
export function cableRows(map: { boxes: (MapBox | ViewBox)[]; lines: MapLine[] }): CableRow[] {
	const byId = new Map(map.boxes.map((b) => [b.id, b]));
	const name = (id: string) => (byId.has(id) ? boxName(byId.get(id)!) : 'A box that is gone');
	const kindOrder = (k: LineKind) => LINE_KINDS.indexOf(k);
	return map.lines
		.map<CableRow>((l) => ({
			id: l.id,
			tag: l.tag,
			from: name(l.from),
			fromPort: l.fromPort,
			to: name(l.to),
			toPort: l.toPort,
			kind: l.kind,
			kindWord: LINE_KIND_INFO[l.kind].word,
			label: l.label,
			channels: l.channels ?? 1,
			status: STATUS_WORD[l.status] || 'Installed',
			display: l.display === 'jump' ? 'Jump tags' : 'Line'
		}))
		.sort(
			(a, b) =>
				kindOrder(a.kind) - kindOrder(b.kind) ||
				naturalTag(a.tag || '￿', b.tag || '￿') ||
				naturalTag(a.from, b.from)
		);
}

/** One CSV field: quoted when needed, and a leading = + - @ is made plain text so a sheet never runs it. */
export function csvField(value: string | number): string {
	let s = String(value);
	if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
	return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const csvLine = (cells: (string | number)[]) => cells.map(csvField).join(',');

export const CABLE_CSV_HEAD = [
	'Tag',
	'From',
	'From port',
	'To',
	'To port',
	'Kind',
	'Label',
	'Channels',
	'Status',
	'Display'
];

/** The schedule as CSV text (CRLF lines, header first). */
export function cablesCsv(rows: CableRow[]): string {
	return (
		[
			csvLine(CABLE_CSV_HEAD),
			...rows.map((r) =>
				csvLine([
					r.tag,
					r.from,
					r.fromPort,
					r.to,
					r.toPort,
					r.kindWord,
					r.label,
					r.channels,
					r.status,
					r.display
				])
			)
		].join('\r\n') + '\r\n'
	);
}

/** A file name from the map's words: letters, digits and dashes, never a path. */
export function csvFileName(room: string, what: string): string {
	const slug = `${room}-${what}`
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60);
	return `${slug || what}.csv`;
}

export interface PartsBox {
	id: string;
	name: string;
	kind: string;
	/** Ports the plan's cables use on this box ("In 3, Out 2"), or how many cables when none are named. */
	ports: string;
	status: string;
}
export interface PartsCables {
	kind: LineKind;
	kindWord: string;
	count: number;
	/** Channels added up across the cables of this kind. */
	channels: number;
}

/**
 * The parts list for one plan: its planned boxes (name, kind, the ports its cables need) and
 * its planned cables grouped by kind with counts and channels. Boxes and cables count when they
 * are planned and belong to the plan. No price, no cost.
 */
export function partsList(
	map: { boxes: (MapBox | ViewBox)[]; lines: MapLine[] },
	planId: string
): { boxes: PartsBox[]; cables: PartsCables[] } {
	const mine = (p?: string) => (p ?? '') === planId;
	const planned = map.boxes.filter((b) => b.status === 'planned' && mine(b.planId));
	const lines = map.lines.filter((l) => l.status === 'planned' && mine(l.planId));
	const boxes = planned.map<PartsBox>((b) => {
		const ports: string[] = [];
		let unnamed = 0;
		for (const l of map.lines) {
			if (l.from !== b.id && l.to !== b.id) continue;
			const words = (l.from === b.id ? l.fromPort : l.toPort).trim();
			if (words) {
				if (!ports.includes(words)) ports.push(words);
			} else unnamed++;
		}
		const extra = unnamed ? `${unnamed} ${unnamed === 1 ? 'cable' : 'cables'}` : '';
		return {
			id: b.id,
			name: boxName(b),
			kind: 'gear' in b && b.gear ? GEAR_KIND_WORDS[b.gear.kind] : 'Label',
			ports: [...ports, extra].filter(Boolean).join(', '),
			status: STATUS_WORD[b.status]
		};
	});
	const cables = LINE_KINDS.flatMap<PartsCables>((kind) => {
		const of = lines.filter((l) => l.kind === kind);
		return of.length
			? [
					{
						kind,
						kindWord: LINE_KIND_INFO[kind].word,
						count: of.length,
						channels: of.reduce((n, l) => n + (l.channels ?? 1), 0)
					}
				]
			: [];
	});
	return { boxes, cables };
}

export function partsCsv(list: ReturnType<typeof partsList>): string {
	return (
		[
			csvLine(['Part', 'Name', 'Kind', 'Ports or cables needed', 'Count', 'Channels']),
			...list.boxes.map((b) => csvLine(['Box', b.name, b.kind, b.ports, 1, ''])),
			...list.cables.map((c) => csvLine(['Cable', c.kindWord, '', '', c.count, c.channels]))
		].join('\r\n') + '\r\n'
	);
}
