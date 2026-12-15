import { describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import ActionBar from './ActionBar.svelte';
import ChipRow from './ChipRow.svelte';
import ConfirmSheet from './ConfirmSheet.svelte';
import ListRow from './ListRow.svelte';
import PageHeader from './PageHeader.svelte';
import Sheet from './Sheet.svelte';
import Tabs from './Tabs.svelte';
import { TOAST_UNDO_DURATION } from '#lib/toast.svelte.js';

vi.mock('$app/state', () => ({
	page: { url: new URL('http://localhost/my'), data: {} },
	// Tabs lights the tab being opened (nav-pending.ts): nothing is on its way here.
	navigating: { to: null }
}));

// The phone kit (docs/DESIGN.md "Phone kit"): what the server sends, so what a screen reader
// and a no-script browser get. Placeholder names only.
const text = (t: string) => createRawSnippet(() => ({ render: () => `<span>${t}</span>` }));
const count = (body: string, part: string) => body.split(part).length - 1;

describe('ActionBar', () => {
	it('draws the note, then back, secondary and primary in that order (primary last, at the right)', () => {
		const { body } = render(ActionBar, {
			props: {
				primary: { label: 'Save and tell the leaders', type: 'submit', form: 'f' },
				secondary: { label: "I can't make it", href: '/my/cant' },
				back: { label: 'Back', href: '/my' },
				note: 'Sam and Pat are on with you'
			}
		});
		expect(body).toContain('Sam and Pat are on with you');
		const back = body.indexOf('Back');
		const second = body.indexOf('I can&#39;t make it') + body.indexOf("I can't make it") + 1;
		const main = body.indexOf('Save and tell the leaders');
		expect(back).toBeGreaterThan(-1);
		expect(second).toBeGreaterThan(back);
		expect(main).toBeGreaterThan(second);
		expect(body).toContain('form="f"');
		expect(body).toContain('href="/my/cant"');
	});
	it('a disabled primary says why, in words beside it', () => {
		const { body } = render(ActionBar, {
			props: {
				primary: { label: "I'll be there", disabled: true, disabledReason: 'Pick a Sunday first' }
			}
		});
		expect(body).toContain('Pick a Sunday first');
		expect(body).toContain('disabled');
	});
	it('a busy primary is disabled and says aria-busy (its busy words come after 300ms)', () => {
		const { body } = render(ActionBar, {
			props: { primary: { label: 'Save', busy: true, busyLabel: 'Saving' } }
		});
		expect(body).toContain('Save');
		expect(body).toContain('disabled');
		expect(body).toContain('aria-busy="true"');
	});
	it('hidden draws nothing', () => {
		const { body } = render(ActionBar, { props: { primary: { label: 'Save' }, hidden: true } });
		expect(body).not.toContain('Save');
	});
});

describe('PageHeader primary and menu', () => {
	it('the primary is in the header and in the docked bar; the menu is one More with the danger item last', () => {
		const { body } = render(PageHeader, {
			props: {
				title: 'Sunday 7 December',
				back: { href: '/my', label: 'Schedule' },
				primary: { label: "I'll be there", onclick: () => {} },
				menu: [
					{ label: 'Give it up', onselect: () => {}, danger: true },
					{ label: 'Add to calendar', href: '/cal' }
				]
			}
		});
		expect(count(body, 'I&#39;ll be there') + count(body, "I'll be there")).toBe(2);
		expect(body).toContain('class="dock');
		expect(body.indexOf('Add to calendar')).toBeLessThan(body.lastIndexOf('Give it up'));
		expect(body).toContain('Schedule');
	});
	it('without primary or menu it is today’s header: no dock, no More', () => {
		const { body } = render(PageHeader, { props: { title: 'People', lede: '4 people' } });
		expect(body).not.toContain('class="dock');
		expect(body).not.toContain('more-phone');
		expect(body).toContain('4 people');
	});
});

describe('ListRow', () => {
	it('facts are separate spans (the dot is drawn, never read), href makes one link', () => {
		const { body } = render(ListRow, {
			props: { title: 'Sam Placeholder', facts: ['Sound', null, '9:30', 'Trained'], href: '/p/1' }
		});
		expect(count(body, 'class="fact')).toBe(3);
		expect(body).not.toContain('·');
		expect(count(body, '<a ')).toBe(1);
	});
	it('onclick makes the row one button with a chevron; selected carries aria-current', () => {
		const { body } = render(ListRow, {
			props: { title: 'Pat Placeholder', onclick: () => {}, selected: true, size: 'dense' }
		});
		expect(body).toContain('<button');
		expect(body).toContain('type="button"');
		expect(body).toContain('aria-current="true"');
		expect(body).toContain('dense');
		expect(body).toContain('class="chev');
	});
	it('a plain row is neither link nor button and has no chevron', () => {
		const { body } = render(ListRow, { props: { title: 'Jordan Placeholder', meta: 'Stream' } });
		expect(body).not.toContain('<a ');
		expect(body).not.toContain('<button');
		expect(body).not.toContain('class="chev');
	});
});

describe('ChipRow and Tabs', () => {
	it('filter chips are a labelled group; views are a nav', () => {
		const group = render(ChipRow, { props: { label: 'Filter', children: text('x') } }).body;
		expect(group).toContain('role="group"');
		expect(group).toContain('aria-label="Filter"');
		const views = render(ChipRow, {
			props: { label: 'Views', kind: 'views', wrap: true, children: text('x') }
		}).body;
		expect(views).toContain('<nav');
		expect(views).not.toContain('role="group"');
		expect(views).toContain('wrap');
	});
	it('Tabs phone="chips" sends both forms; the default sends the underline row only', () => {
		const items = [
			{ href: '/a', label: 'Roster' },
			{ href: '/b', label: 'Roles' }
		];
		const chips = render(Tabs, {
			props: { items, current: '/a', label: 'People', phone: 'chips' }
		}).body;
		expect(chips).toContain('as-chips');
		expect(chips).toContain('wide-only');
		expect(count(chips, 'Roster')).toBe(2);
		const plain = render(Tabs, { props: { items, current: '/a', label: 'People' } }).body;
		expect(plain).not.toContain('as-chips');
		expect(count(plain, 'Roster')).toBe(1);
	});
	it('Tabs keeps every tab in the row on a phone: no folded "More", only real overflow', () => {
		const items = [
			{ href: '/a', label: 'Sundays' },
			{ href: '/b', label: 'Draft rota' },
			{ href: '/c', label: 'Events' },
			{ href: '/d', label: 'Plan' }
		];
		const four = render(Tabs, { props: { items, current: '/a', label: 'Views' } }).body;
		expect(four).not.toContain('menu-slot');
		expect(four).not.toContain('foldable');
		for (const i of items) expect(four).toContain(`href="${i.href}"`);
		const more = render(Tabs, {
			props: { items, current: '/a', overflow: [{ href: '/e', label: 'Away check' }] }
		}).body;
		expect(count(more, 'menu-slot')).toBe(1);
	});
	it('Tabs draws a two-view tab as its two views at every width, lit by viewCurrent', () => {
		const items = [
			{ href: '/a', label: 'Sundays' },
			{
				href: '/ev',
				label: 'Events',
				views: [
					{ href: '/ev', label: 'Events' },
					{ href: '/sh', label: 'Shoots' }
				]
			}
		];
		const { body } = render(Tabs, { props: { items, current: '/ev', viewCurrent: '/sh' } });
		expect(body).toContain('split');
		expect(body).toContain('wide-tab');
		expect(count(body, 'phone-tab')).toBe(2);
		expect(body).toMatch(/href="\/sh"[^>]*class="[^"]*phone-tab[^"]*on/);
		// Three views stand in the tab's place only while it is lit; never a chip row under the strip.
		const three = render(Tabs, {
			props: {
				items: [{ ...items[1], views: [...items[1].views!, { href: '/x', label: 'X' }] }],
				current: '/ev'
			}
		}).body;
		expect(count(three, 'phone-tab')).toBe(3);
		const unlit = render(Tabs, {
			props: {
				items: [{ ...items[1], views: [...items[1].views!, { href: '/x', label: 'X' }] }, items[0]],
				current: '/a'
			}
		}).body;
		expect(unlit).not.toContain('phone-tab"');
	});
});

describe('Sheet and ConfirmSheet', () => {
	it('Sheet draws its subtitle, chips and footer under one labelled dialog', () => {
		const { body } = render(Sheet, {
			props: {
				open: true,
				title: 'Ask Sam to cover',
				subtitle: 'Sunday 7 December, Sound',
				chips: text('Trained'),
				footer: text('Ask Sam'),
				children: text('Body')
			}
		});
		expect(count(body, '<dialog')).toBe(1);
		expect(body).toContain('Ask Sam to cover');
		expect(body).toContain('Sunday 7 December, Sound');
		expect(body).toContain('Trained');
		expect(body).toContain('Ask Sam');
		expect(body).toMatch(/aria-labelledby="[^"]+"/);
	});
	it('ConfirmSheet words both buttons, cancel first, and shows at most four rows', () => {
		const { body } = render(ConfirmSheet, {
			props: {
				open: true,
				title: "Archive Sam's request",
				body: 'It leaves the queue.',
				rows: [
					{ label: 'Sunday', value: '7 December' },
					{ label: 'Job', value: 'Sound' },
					{ label: 'Service', value: '9:30' },
					{ label: 'Asked', value: 'Tuesday' },
					{ label: 'Extra', value: 'Dropped' }
				],
				confirmLabel: 'Archive',
				onconfirm: () => {}
			}
		});
		expect(body.indexOf('Cancel')).toBeLessThan(body.lastIndexOf('Archive'));
		expect(body).toContain('Asked');
		expect(body).not.toContain('Dropped');
		expect(body).not.toMatch(/>\s*(OK|Yes|Confirm)\s*</);
	});
});

describe('toasts', () => {
	it('an Undo toast stays at least eight seconds', () => {
		expect(TOAST_UNDO_DURATION).toBe(8000);
	});
});
