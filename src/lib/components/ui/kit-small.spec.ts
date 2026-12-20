import { describe, expect, it } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import Button from './Button.svelte';
import EmptyState from './EmptyState.svelte';
import KpiStrip from './KpiStrip.svelte';
import SettingRow from './SettingRow.svelte';
import SettingsGroup from './SettingsGroup.svelte';
import Skeleton from './Skeleton.svelte';
import StatTile from './StatTile.svelte';

const text = (t: string) => createRawSnippet(() => ({ render: () => `<span>${t}</span>` }));

describe('EmptyState kind and variant', () => {
	it('first (default): the drawing that goes with the icon, title, the action', () => {
		const { body } = render(EmptyState, {
			props: { title: 'No Sundays yet', action: text('Add one') }
		});
		expect(body).toContain('calendar-light.svg');
		expect(body).not.toContain('class="ring');
		expect(body).toContain('No Sundays yet');
		expect(body).toContain('Add one');
	});
	it('keeps the plain icon when something went wrong, when filtered and when compact', () => {
		for (const props of [{ art: null }, { kind: 'filtered' as const }, { compact: true }]) {
			const { body } = render(EmptyState, { props: { title: 'Could not load', ...props } });
			expect(body).toContain('class="ring');
			expect(body).not.toContain('<img');
		}
	});
	it('filtered has a default title and a Clear filters button', () => {
		const { body } = render(EmptyState, { props: { kind: 'filtered', onclear: () => {} } });
		expect(body).toContain('Nothing matches these filters');
		expect(body).toContain('Clear filters');
	});
	it('done and nobody never draw a button, even with an action', () => {
		for (const kind of ['done', 'nobody'] as const) {
			const { body } = render(EmptyState, {
				props: { kind, title: 'All caught up', action: text('Add one') }
			});
			expect(body).toContain('All caught up');
			expect(body).not.toContain('Add one');
			expect(body).not.toContain('<button');
		}
	});
	it('line is one grey line with no icon or ring; end is a centred closing line', () => {
		const line = render(EmptyState, { props: { variant: 'line', title: 'Nothing marked' } }).body;
		expect(line).toContain('Nothing marked');
		expect(line).not.toContain('class="ring');
		expect(line).not.toContain('<svg');
		const end = render(EmptyState, {
			props: { variant: 'end', title: 'That is everything coming up.' }
		}).body;
		expect(end).toContain('That is everything coming up.');
		expect(end).toMatch(/class="[^"]*\bend\b/);
		expect(end).not.toContain('class="ring');
	});
});

describe('pending figures', () => {
	it('StatTile draws a dash that says it is not available yet', () => {
		const { body } = render(StatTile, { props: { label: 'Confirmed', value: 0, pending: true } });
		expect(body).toContain('aria-label="Not available yet"');
		expect(body).not.toMatch(/>0</);
	});
	it('StatTile without pending is unchanged', () => {
		const { body } = render(StatTile, { props: { label: 'Confirmed', value: 7 } });
		expect(body).toContain('>7<');
		expect(body).not.toContain('Not available yet');
	});
	it('KpiStrip marks one item pending and leaves the other', () => {
		const { body } = render(KpiStrip, {
			props: {
				label: 'Totals',
				items: [
					{ label: 'Confirmed', value: 0, pending: true },
					{ label: 'Open', value: 4 }
				]
			}
		});
		expect(body.match(/aria-label="Not available yet"/g)).toHaveLength(1);
		expect(body).toContain('>4<');
	});
});

describe('Button busyLabel', () => {
	it('server render keeps the normal label (the verb only shows after 300ms in a browser)', () => {
		const { body } = render(Button, {
			props: { busy: true, busyLabel: 'Saving', children: text('Save') }
		});
		expect(body).toContain('aria-busy="true"');
		expect(body).toContain('Save');
		expect(body).not.toContain('Saving');
	});
});

describe('Skeleton rows', () => {
	it('is quiet before the delay, so the server markup draws nothing', () => {
		const { body } = render(Skeleton, { props: { variant: 'rows', lines: 4 } });
		expect(body).not.toContain('srow');
	});
	it('with no delay it is in the first page sent, so a slow phone never sees an empty card', () => {
		const { body } = render(Skeleton, { props: { variant: 'rows', lines: 4, delay: 0 } });
		expect(body).toContain('role="status"');
	});
});

describe('SettingsGroup and SettingRow', () => {
	const rows = createRawSnippet(() => ({ render: () => '<i></i>' }));
	it('a link row is one anchor with its value and a chevron', () => {
		const { body } = render(SettingRow, {
			props: { label: 'Appearance', value: 'Dark', href: '#appearance' }
		});
		expect(body).toMatch(/<a [^>]*href="#appearance"/);
		expect(body).toContain('Appearance');
		expect(body).toContain('Dark');
		expect(body).toContain('<svg');
	});
	it('saved shows a polite "Saved"; tag and consequence draw their words', () => {
		const { body } = render(SettingRow, {
			props: {
				label: 'Reminders',
				saved: true,
				tag: 'Sends to phones',
				consequence: 'Everyone on the rota gets a nudge.',
				children: rows
			}
		});
		// The word follows its tick inside the polite region.
		expect(body).toMatch(/aria-live="polite"[^>]*>.*?<\/svg>(<!---->)?Saved</s);
		expect(body).toContain('Sends to phones');
		expect(body).toContain('Everyone on the rota gets a nudge.');
	});
	it('without saved there is no Saved word', () => {
		const { body } = render(SettingRow, { props: { label: 'Reminders', children: rows } });
		expect(body).not.toContain('Saved<');
	});
	it('dim shows the hint and leaves every row drawn', () => {
		const inner = createRawSnippet(() => ({
			render: () => '<p id="r1">One</p><p id="r2">Two</p><p id="r3">Three</p>'
		}));
		const { body } = render(SettingsGroup, {
			props: { title: 'Notifications', dim: true, children: inner }
		});
		expect(body).toContain('Turn this on to change these');
		expect(body).toContain('Three');
		expect(render(SettingsGroup, { props: { title: 'N', children: inner } }).body).not.toContain(
			'Turn this on'
		);
	});
});
