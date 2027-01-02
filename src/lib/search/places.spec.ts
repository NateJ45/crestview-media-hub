// Every group in Settings and every card and switch on Switches is found by its name, at the heading
// it has on the page. The pages themselves are read, so a new one without a line here fails.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MY_SETTINGS, SWITCH_PLACES, jobPlace, type Place } from './places.js';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
/** Each group a page draws, as `id title`: the two stand together in its markup. */
const groups = (code: string) =>
	[...code.matchAll(/<SettingsGroup\s+id="([^"]+)"\s+title="([^"]+)"/g)].map(
		(m) => `${m[1]} ${m[2]}`
	);
const named = (places: readonly Place[]) =>
	places.map((p) => `${p.href.split('#')[1]} ${p.title}`).sort();

describe('settings by name', () => {
	it('has every group of Settings, under its own heading', () => {
		const code = read('routes/(team)/my/settings/+page.svelte');
		// A guardian's own group: nothing here could say who has one.
		const drawn = groups(code).filter((g) => !g.startsWith('children '));
		expect(drawn.length).toBeGreaterThan(4);
		expect(named(MY_SETTINGS)).toEqual(drawn.sort());
	});

	it('has every card of Switches, under its own heading', () => {
		const onLinks = groups(read('lib/components/switches/LinksView.svelte'));
		const onSwitches = [
			'pwa/PushAdminCard',
			'admin/SwitchesFull',
			'search/SearchSetup',
			'admin/WorshipSwitches'
		]
			.flatMap((f) => groups(read(`lib/components/${f}.svelte`)))
			// A way to the other view, and the set-up guides that go once they are done.
			.filter((g) => !/^(more|steps) /.test(g));
		const at = (view: string) => SWITCH_PLACES.filter((p) => p.href.startsWith(`${view}#`));
		expect(named(at('/admin/switches?show=links'))).toEqual(onLinks.sort());
		expect(named(at('/admin/switches'))).toEqual(onSwitches.sort());
	});

	it('finds a switch or a field by the name it has on the page', () => {
		const code = read('lib/components/switches/LinksView.svelte');
		const labels = [...code.matchAll(/@render (?:toggle|field)\(\s*'[^']+',\s*'([^']+)'/g)].map(
			(m) => m[1]
		);
		expect(labels.length).toBeGreaterThan(20);
		const words = SWITCH_PLACES.map((p) => `${p.title} ${p.words}`.toLowerCase());
		expect(labels.filter((l) => !words.some((w) => w.includes(l.toLowerCase())))).toEqual([]);
	});
});

describe('a job by name', () => {
	it('opens its panel on People, and says whose job it is', () => {
		const p = jobPlace({ key: 'front door', team: 'av', name: 'Front door' });
		expect(p.href).toBe('/my/team/people?team=av&open=front%20door');
		expect([p.title, p.where]).toEqual(['Front door', 'AV job']);
	});
});
