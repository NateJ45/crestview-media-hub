// Slice 7 of the booth map: what depends on a box, and which boxes are worth a second look.
// Pure and neutral: names of equipment only, never people; nothing here is red or a score a
// volunteer sees (the ranking is for leaders and says its reasons in words).
import { boxName, downstreamOf, viewAs, type ViewMap } from './gear-map.js';

export type Impact = { names: string[]; line: string };

const MAX_NAMES = 4;

function list(names: string[]): string {
	const shown = names.slice(0, MAX_NAMES);
	const more = names.length - shown.length;
	const parts = more > 0 ? [...shown, `${more} more`] : shown;
	if (parts.length <= 1) return parts[0] ?? '';
	return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** The boxes that lose signal if this one is out, as the room is today (planned parts left out). */
export function impactOf(map: ViewMap, boxId: string): Impact {
	const today = viewAs(map, 'today');
	if (!today.boxes.some((b) => b.id === boxId)) {
		return { names: [], line: 'It is not on the map as it is today.' };
	}
	const byId = new Map(today.boxes.map((b) => [b.id, b]));
	const names = downstreamOf(today, boxId).flatMap((id) => {
		const b = byId.get(id);
		return b ? [boxName(b)] : [];
	});
	return {
		names,
		line: names.length
			? `If this is out, ${list(names)} ${names.length === 1 ? 'loses' : 'lose'} signal.`
			: 'Nothing else on the map depends on it.'
	};
}

export type ReplaceFacts = {
	boxId: string;
	gearId: string;
	name: string;
	openFaults: number;
	recentFaults: number;
	installedYear: number | null;
	/** How many boxes sit downstream of it. */
	downstream: number;
};

export type ReplaceRow = ReplaceFacts & { reasons: string[]; score: number };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * "Worth replacing?": boxes with open or recent fault reports, or years behind them. A reading
 * aid for a leader, never a verdict: each row says why in words. Boxes with nothing to say are
 * left out, so a healthy room shows an empty list.
 */
export function rankReplacing(facts: ReplaceFacts[], year: number): ReplaceRow[] {
	const rows: ReplaceRow[] = [];
	for (const f of facts) {
		const reasons: string[] = [];
		let score = 0;
		if (f.openFaults) {
			reasons.push(plural(f.openFaults, 'open report', 'open reports'));
			score += f.openFaults * 3;
		}
		const earlier = Math.max(0, f.recentFaults - f.openFaults);
		if (earlier) {
			reasons.push(`${plural(earlier, 'fixed report', 'fixed reports')} in the last year`);
			score += earlier;
		}
		const age = f.installedYear ? year - f.installedYear : 0;
		if (f.installedYear && age >= 5) {
			reasons.push(`installed in ${f.installedYear}`);
			score += age >= 8 ? 2 : 1;
		}
		if (!score) continue;
		if (f.downstream) {
			reasons.push(`${plural(f.downstream, 'box', 'boxes')} depend on it`);
			score += f.downstream > 2 ? 1 : 0;
		}
		rows.push({ ...f, reasons, score });
	}
	return rows.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}
