// "Trace the signal": questions made, at play time, from the live booth map. "Which box feeds
// the Stream PC?" and "What does the Stagebox feed next?". The drill holds no booth detail of
// its own: with no map drawn there is nothing to ask, and it says so. Every wrong choice is a
// box that is not on the asked side of it at all (not upstream for "feeds", not downstream for
// "next"), so any honest answer is right, and the answer says which cable joins the pair. Names of
// equipment only, never a person. Pure.
import { asChoice, type PickData, type PickQuestion } from './questions.js';
import { shuffled } from './drills.js';

export interface TraceBox {
	id: string;
	name: string;
}
export interface TraceLine {
	from: string;
	to: string;
	/** The line's type in words ("Audio", "Network"). */
	kind: string;
	/** What the leader wrote on the line, if anything ("Ch 1", "Snake"). */
	label: string;
}
/** One live map, as the drill needs it: today's installed boxes and lines. */
export interface TraceMap {
	id: string;
	room: string;
	boxes: TraceBox[];
	lines: TraceLine[];
}

/** Questions in a round. */
export const TRACE_ROUND = 5;

/** Boxes the signal reaches from this one (forward), or that reach it (not forward), by any hops. */
function reach(map: TraceMap, start: string, forward: boolean): Set<string> {
	const seen = new Set<string>([start]);
	const queue = [start];
	while (queue.length) {
		const at = queue.shift()!;
		for (const l of map.lines) {
			if ((forward ? l.from : l.to) !== at) continue;
			const far = forward ? l.to : l.from;
			if (!seen.has(far)) {
				seen.add(far);
				queue.push(far);
			}
		}
	}
	return seen;
}

const cable = (l: TraceLine) => `${l.kind.toLowerCase()}${l.label ? ` (${l.label})` : ''} cable`;

/** Every question this map can ask, before any are picked. */
function candidates(map: TraceMap): PickData[] {
	const names = new Map(map.boxes.map((b) => [b.id, b.name]));
	const out: PickData[] = [];
	const used = new Set<string>();
	for (const box of map.boxes) {
		for (const [dir, ask] of [
			['in', `Which box feeds the ${box.name}?`],
			['out', `What does the ${box.name} feed next?`]
		] as const) {
			// Honest answers are every box on that side, however far; only those are kept out of the choices.
			const side = reach(map, box.id, dir === 'out');
			const strangers = map.boxes.filter((b) => !side.has(b.id));
			const lines = map.lines.filter((l) => (dir === 'in' ? l.to : l.from) === box.id);
			if (!lines.length) continue;
			// One right answer: the first neighbour in map order; other real neighbours are never offered.
			const line = lines[0];
			const rightId = dir === 'in' ? line.from : line.to;
			const right = names.get(rightId);
			if (!right || right === box.name) continue;
			const wrong = [
				...new Set(strangers.map((b) => b.name).filter((n) => n !== right && n !== box.name))
			];
			if (wrong.length < 2) continue;
			const key = `${dir}:${box.id}`;
			if (used.has(key)) continue;
			used.add(key);
			out.push({
				id: `${map.id}:${key}`,
				prompt: ask,
				options: [{ text: right }, ...wrong.slice(0, 3).map((text) => ({ text }))],
				answer: 0,
				why:
					dir === 'in'
						? `The ${right} sends into the ${box.name} over a ${cable(line)}.`
						: `The ${box.name} sends into the ${right} over a ${cable(line)}.`
			});
		}
	}
	return out;
}

/**
 * A round from the live maps: up to `TRACE_ROUND` questions in a repeatable order for the seed.
 * Fewer than three means the maps are too small to practise on; the page then says what to
 * draw first (an empty list).
 */
export function traceRound(maps: readonly TraceMap[], seed: number): PickQuestion[] {
	const all = maps.flatMap((m) => candidates(m));
	if (all.length < 3) return [];
	return shuffled(all, seed)
		.slice(0, TRACE_ROUND)
		.map((q, i) => asChoice(q, seed + i * 13 + 5));
}
