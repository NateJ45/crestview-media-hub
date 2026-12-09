// Server-rendered markup of the Worship screens: they draw from plain data without errors, say
// "Needed" and the first names in words, link only where they should, and carry no contact data.
import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { parseWiki } from '#lib/editor/index.js';
import WorshipHome from '../../../routes/worship-team/+page.svelte';
import NewsList from './NewsList.svelte';
import OrderSheet from './OrderSheet.svelte';
import { defaultOrders } from '#lib/order-doc.js';

// PageHeader reads the current address; there is no request here.
vi.mock('$app/state', async () => {
	const { HUB_SETTINGS_DEFAULTS } = await import('#lib/hub-settings.js');
	return {
		page: { url: new URL('https://hub.example/worship'), data: { settings: HUB_SETTINGS_DEFAULTS } }
	};
});

const week = {
	date: '2026-11-29',
	services: [
		{
			title: 'Traditional',
			kind: 'svcT' as const,
			time: '9:30',
			room: 'Main Sanctuary',
			members: [
				{ first: 'Pat', role: 'Sound', tone: 'sound' as const, needed: false },
				{ first: '', role: 'Stream', tone: 'stream' as const, needed: true }
			]
		}
	]
};

const home = (over: Record<string, unknown> = {}) => ({
	week,
	worship: null,
	hasOrder: false,
	news: { items: [], total: 0, unread: 0 },
	guides: [],
	courses: [],
	myEvents: [],
	eventsLink: false,
	canWriteNews: false,
	canEditGuides: false,
	...over
});

describe('/worship-team overview', () => {
	it('shows the services with first names and what is still needed, and the usual-order link', () => {
		const { body } = render(WorshipHome, { props: { data: home() } as never });
		expect(body).toContain('Pat');
		expect(body).toContain('Someone needed');
		expect(body).toContain('9:30 am');
		expect(body).toContain('Main Sanctuary');
		expect(body).toContain('href="/worship-team/order"');
		expect(body).toContain('The usual order');
		expect(body).toContain('https://churchfront.com');
		// Nothing to write or edit for the band.
		expect(body).not.toContain('/admin/news');
		expect(body).not.toContain('/admin/wiki');
		expect(body).not.toContain('@');
	});

	it('the worship leader sees the write and edit links; the guides and course are listed', () => {
		const { body } = render(WorshipHome, {
			props: {
				data: home({
					canWriteNews: true,
					canEditGuides: true,
					guides: [
						{ id: 'g1', slug: 'worship/soundcheck', title: 'Soundcheck', summary: 'Line check' }
					],
					courses: [{ slug: 'band-and-booth', title: 'Band and booth', summary: 's', lessons: 4 }],
					news: {
						items: [
							{
								slug: 'abc',
								title: 'Choir night',
								pinned: true,
								unread: true,
								publishedAt: '2026-11-23T15:00:00.000Z'
							}
						],
						total: 1,
						unread: 1
					}
				})
			} as never
		});
		expect(body).toContain('href="/admin/news"');
		expect(body).toContain('href="/admin/wiki"');
		expect(body).toContain('href="/wiki/worship/soundcheck"');
		expect(body).toContain('href="/my/learn/c/band-and-booth"');
		expect(body).toContain('href="/worship-team/news#abc"');
		expect(body).toContain('Choir night');
		expect(body).toContain('1 new');
	});

	it('shows the person their own events; off the rota the rows do not link', () => {
		const ev = {
			id: 'e1',
			title: 'Band night',
			date: '2026-12-12',
			time: '7:00 pm',
			place: 'Sanctuary',
			roles: ['Keys']
		};
		const off = render(WorshipHome, {
			props: { data: home({ myEvents: [ev], eventsLink: false }) } as never
		}).body;
		expect(off).toContain('Your events');
		expect(off).toContain('Band night');
		expect(off).toContain('Sat, Dec 12, 7:00 pm, Sanctuary. Keys');
		expect(off).not.toContain('/my/events');
		expect(off).toContain('ask the worship leader');
		const on = render(WorshipHome, {
			props: { data: home({ myEvents: [ev], eventsLink: true }) } as never
		}).body;
		expect(on).toContain('href="/my/events?open=e1"');
		expect(render(WorshipHome, { props: { data: home() } as never }).body).not.toContain(
			'Your events'
		);
	});

	it('says so when nothing is on the rota', () => {
		const { body } = render(WorshipHome, {
			props: { data: home({ week: { date: null, services: [] } }) } as never
		});
		expect(body).toContain('No services coming up');
		expect(body).not.toContain('/worship-team/order');
	});
});

describe('shared news list', () => {
	it('one card each, with who it is for in words', () => {
		const { body } = render(NewsList, {
			props: {
				items: [
					{
						slug: 'abc',
						title: 'Choir night',
						doc: parseWiki('Thursday at **7**.'),
						audience: 'worship',
						pinned: false,
						publishedAt: '2026-11-23T15:00:00.000Z',
						by: 'Wendy',
						unread: true
					}
				],
				emptyTitle: 'None',
				emptyText: 'Nothing.'
			}
		});
		expect(body).toContain('Choir night');
		expect(body).toContain('For the Worship team');
		expect(body).toContain('From Wendy');
		expect(body).toContain('New');
		const none = render(NewsList, {
			props: { items: [], emptyTitle: 'No worship news yet', emptyText: 'Nothing.' }
		});
		expect(none.body).toContain('No worship news yet');
	});
});

describe('order sheet for the worship team', () => {
	const data = {
		date: '2026-11-29',
		teams: {
			Traditional: [
				{
					name: 'Pat',
					role: 'Sound',
					tone: 'sound' as const,
					needed: false,
					you: false,
					confirmed: false
				}
			],
			Contemporary: null
		},
		served: [],
		mine: [],
		usual: defaultOrders(),
		week: {},
		blocking: null,
		unread: [],
		docs: { Traditional: [], Contemporary: [] }
	};
	it('draws the usual order with first names, no "your job" and no use counting', () => {
		const { body } = render(OrderSheet, {
			props: { data, back: { href: '/worship-team', label: 'Overview' }, worship: true } as never
		});
		expect(body).toContain('The usual order');
		expect(body).toContain('what each booth job does');
		expect(body).toContain('href="/worship-team"');
		expect(body).toContain('Pat');
		expect(body).not.toContain('your job');
		expect(body).not.toContain('/my/this-sunday');
		// Who is on each job shows as avatars, but the worship team never links into the directory.
		expect(body).toContain('aria-label="Sound: Pat"');
		expect(body).not.toContain('/my/team');
	});
});
