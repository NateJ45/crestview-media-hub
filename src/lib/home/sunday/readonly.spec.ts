// The arrivals switch, read from the source so a later edit cannot quietly undo it:
// "I'm here" lamps follow ARRIVALS, and a previewed home draws nothing that writes.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(p, 'utf8');

describe('the arrivals switch', () => {
	it('"Here" and "Not here yet" exist only when ARRIVALS is on', () => {
		// `here` is null unless arrivalsOn(env); the station draws a lamp and HereButton only from it.
		expect(read('src/routes/(team)/my/schedule/[date]/live/+page.server.ts')).toMatch(
			/arrivalsOn\(env\)\s*\?\s*hereState\(/
		);
	});
});

describe('a previewed home is read only by construction', () => {
	it('draws no fieldset and skips every write control', () => {
		const page = read('src/routes/(team)/my/+page.svelte');
		// The calm home (step 2) has no preview and no fieldset.
		expect(page).not.toContain('<fieldset');
		expect(page).not.toContain('data.preview');
	});
	it('keeps the tour, the feedback sheet and the moments away', () => {
		const shell = read('src/lib/components/AppShell.svelte');
		expect(shell).toContain('{#if who && !previewing}<TourHost />{/if}');
		expect(shell).toContain("can(page.data.myRoles, 'feedback.send') && !previewing");
		expect(read('src/routes/(team)/+layout.svelte')).toContain('!previewing ? xpRail');
	});
});
