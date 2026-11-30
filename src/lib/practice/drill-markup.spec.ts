import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import FindFault from '#lib/components/practice/FindFault.svelte';
import FrameIt from '#lib/components/practice/FrameIt.svelte';
import OnCue from '#lib/components/practice/OnCue.svelte';
import SignalPath from '#lib/components/practice/SignalPath.svelte';
import WhichFirst from '#lib/components/practice/WhichFirst.svelte';
import { FAULTS } from './find-fault.js';

// A curious player reads the inspector: before an answer is chosen, nothing in the markup of a
// round may mark the right option. The answers are checked in functions, never printed.
const props = { learn: false, round: 0, finish: () => {} };
const MARKERS = [
	/class="[^"]*\b(found|tried|right|not|hint|ok|off|better|correct|answer)\b[^"]*"/,
	/data-(correct|answer|right|solution|ok)/i,
	/aria-(correct|invalid|current)="/,
	// inside a tag: an attribute, a class or an id (the page may say "answer" in its own words)
	/<[^>]*\b(correct|answer|solution)\b[^>]*>/i
];

describe('an unanswered round carries no marker on the right option', () => {
	const drills: [string, unknown, Record<string, unknown>][] = [
		['Find the fault', FindFault, props],
		['Signal path', SignalPath, props],
		['On cue', OnCue, props],
		['Frame it', FrameIt, props],
		[
			'Which first',
			WhichFirst,
			{
				...props,
				cards: [
					{
						slug: 'a',
						title: 'No sound',
						tries: [{ text: 'One' }, { text: 'Two' }, { text: 'Three' }]
					},
					{
						slug: 'b',
						title: 'No picture',
						tries: [{ text: 'Four' }, { text: 'Five' }, { text: 'Six' }]
					}
				]
			}
		]
	];
	for (const [name, component, p] of drills) {
		it(name, () => {
			const { body } = render(component as never, { props: p as never });
			for (const m of MARKERS) {
				const hit = body.match(m);
				expect(hit, `${name}: ${hit?.[0]}`).toBeNull();
			}
		});
	}

	it('Find the fault: every round shows the same control states in words, none worded as the answer', () => {
		for (let round = 0; round < FAULTS.length; round++) {
			const { body } = render(FindFault as never, { props: { ...props, round } as never });
			for (const f of FAULTS) {
				expect(body).not.toContain(f.explain);
			}
			expect(body).not.toContain('It was');
		}
	});
});
