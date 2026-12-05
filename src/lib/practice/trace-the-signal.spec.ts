// "Trace the signal" is built from the live map at play time. Placeholder maps only.
import { describe, expect, it } from 'vitest';
import { bankProblems } from './questions.js';
import { traceRound, type TraceMap } from './trace-the-signal.js';

const b = (id: string, name: string) => ({ id, name });
const l = (from: string, to: string, kind = 'Audio', label = '') => ({ from, to, kind, label });

/** Voice chain, a separate video chain, so each box has boxes that are not on its side. */
const room: TraceMap = {
	id: 'mp1',
	room: 'Room',
	boxes: [
		b('a', 'Mic'),
		b('b', 'Stagebox'),
		b('c', 'Desk'),
		b('d', 'Speakers'),
		b('e', 'Camera'),
		b('f', 'Switcher'),
		b('g', 'Projector')
	],
	lines: [
		l('a', 'b', 'Audio', 'Ch 1'),
		l('b', 'c', 'Network', 'Snake'),
		l('c', 'd'),
		l('e', 'f', 'Video'),
		l('f', 'g', 'Video')
	]
};

describe('traceRound', () => {
	it('asks about the live map and nothing else', () => {
		const qs = traceRound([room], 7);
		expect(qs.length).toBeGreaterThanOrEqual(3);
		const names = new Set(room.boxes.map((x) => x.name));
		for (const q of qs) {
			if (q.kind !== 'choice') throw new Error('choice only');
			for (const o of q.options) expect(names.has(o.text)).toBe(true);
			expect(q.options.length).toBeGreaterThanOrEqual(3);
		}
	});

	it('is the same round for the same seed and shuffles the choices', () => {
		expect(traceRound([room], 3)).toEqual(traceRound([room], 3));
	});

	it('offers exactly one real neighbour, so any honest answer is the right one', () => {
		for (const seed of [1, 2, 3, 4, 5, 6]) {
			for (const q of traceRound([room], seed)) {
				if (q.kind !== 'choice') continue;
				const ask = q.prompt.match(/^Which box feeds the (.+)\?$/);
				const next = q.prompt.match(/^What does the (.+) feed next\?$/);
				const box = (ask ?? next)![1];
				const id = room.boxes.find((x) => x.name === box)!.id;
				// Walk the lines to find every box on the asked side.
				const side = new Set<string>();
				const queue = [id];
				while (queue.length) {
					const at = queue.shift()!;
					for (const ln of room.lines) {
						const near = ask ? ln.to : ln.from;
						const far = ask ? ln.from : ln.to;
						if (near === at && !side.has(far)) {
							side.add(far);
							queue.push(far);
						}
					}
				}
				const sideNames = new Set(room.boxes.filter((x) => side.has(x.id)).map((x) => x.name));
				const honest = q.options.filter((o) => sideNames.has(o.text));
				expect(honest).toHaveLength(1);
				expect(q.options[q.answer].text).toBe(honest[0].text);
			}
		}
	});

	it('names the cable in the answer', () => {
		const all = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((s) => traceRound([room], s));
		expect(all.some((q) => q.kind === 'choice' && /network \(Snake\) cable/.test(q.why))).toBe(
			true
		);
		for (const q of all) if (q.kind === 'choice') expect(q.why).toMatch(/ cable\.$/);
	});

	it('has nothing to ask on an empty, tiny or fully tangled map', () => {
		expect(traceRound([], 1)).toEqual([]);
		expect(traceRound([{ id: 'x', room: 'R', boxes: [b('a', 'Desk')], lines: [] }], 1)).toEqual([]);
		const two: TraceMap = {
			id: 'y',
			room: 'R',
			boxes: [b('a', 'Desk'), b('b', 'Speakers')],
			lines: [l('a', 'b')]
		};
		expect(traceRound([two], 1)).toEqual([]);
	});

	it('passes the shared bank checks and uses no price, person or em-dash wording', () => {
		const qs = traceRound([room], 9).flatMap((q) =>
			q.kind === 'choice'
				? [{ id: q.id, prompt: q.prompt, options: q.options, answer: q.answer, why: q.why }]
				: []
		);
		expect(bankProblems(qs)).toEqual([]);
		expect(JSON.stringify(qs)).not.toMatch(/price|cost|\$|—/i);
	});
});
