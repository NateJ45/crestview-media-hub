// Server-rendered markup of the Worship screens: they draw from plain data without errors, say
// "Needed" and the first names in words, link only where they should, and carry no contact data.
import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import WorshipHome from '../../../routes/worship-team/+page.svelte';

// PageHeader reads the current address; there is no request here.
vi.mock('$app/state', async () => {
	const { HUB_SETTINGS_DEFAULTS } = await import('#lib/hub-settings.js');
	return {
		page: { url: new URL('https://hub.example/worship'), data: { settings: HUB_SETTINGS_DEFAULTS } }
	};
});

import { worshipCards } from '#lib/home/home-cards.js';

const home = (over: Record<string, unknown> = {}) => ({
	today: '2026-11-29',
	from: '2026-11-29',
	hello: 'Good morning',
	name: 'Sam',
	awayMonth: null,
	shoots: [],
	music: {},
	week: { date: '2026-11-29' },
	hasOrder: false,
	orderHref: '/my/schedule/next?tab=order',
	band: [],
	choir: null,
	events: [],
	needs: null,
	signups: [],
	canWriteNews: false,
	more: [],
	...over
});

describe('/worship-team home', () => {
	it('is the calm home: a greeting, the usual-order row, and no contact data', () => {
		const { body } = render(WorshipHome, { props: { data: home() } as never });
		expect(body).toContain('Good morning, Sam');
		expect(body).toContain('href="/my/schedule/next?tab=order"');
		expect(body).toContain('The usual order');
		expect(body).toContain('When the worship leaders put you on a Sunday');
		// Nothing to write for a band member.
		expect(body).not.toContain('/worship-team/news?manage=1');
		expect(body).not.toContain('@');
	});

	it("a worship leader's page brings Needs you, and a band member's does not", async () => {
		const { load } = await import('../../../routes/worship-team/+page.js');
		const page = async (needs: unknown) =>
			(await load({ data: home({ needs }) } as never)) as { NeedsYou: unknown };
		expect((await page(null)).NeedsYou).toBeNull();
		const { body } = render(WorshipHome, { props: { data: await page([]) } as never });
		expect(body).toContain('Needs you');
		expect(body).toContain('Every band Sunday in the next three weeks has what it needs');
	});

	it("a planned order reads as this Sunday's, and a leader gets the write link", () => {
		const { body } = render(WorshipHome, {
			props: { data: home({ hasOrder: true, canWriteNews: true }) } as never
		});
		expect(body).toContain("This Sunday's order");
		expect(body).toContain('href="/worship-team/news?manage=1"');
	});

	it('a band seat that waits is an answer card, posting the existing band action', () => {
		const { body } = render(WorshipHome, {
			props: {
				data: home({
					band: [
						{
							date: '2026-12-06',
							serviceKey: '2026-12-06:cont',
							name: 'Contemporary',
							position: 'Keys',
							confirmed: false,
							declined: false,
							rehearsal: '',
							time: '9:00'
						}
					]
				})
			} as never
		});
		expect(body).toContain('Keys');
		expect(body).toContain('Pending');
		expect(body).toContain("I'll be there");
	});

	it('the quiet cards link the news post, the course and the week', () => {
		const more = worshipCards({
			news: {
				slug: 'abc',
				title: 'Choir night',
				by: 'Pat',
				publishedAt: '2026-11-23T15:00:00.000Z'
			},
			course: { slug: 'band-and-booth', title: 'Band and booth', lessons: 4 },
			playlists: [],
			orderHref: '/my/schedule/next?tab=order',
			hasOrder: true,
			links: []
		});
		const { body } = render(WorshipHome, { props: { data: home({ more }) } as never });
		expect(body).toContain('href="/my/learn/c/band-and-booth"');
		expect(body).toContain('href="/worship-team/news#abc"');
		expect(body).toContain('Choir night');
	});

	it('says so when nothing is on the rota, and has no order row', () => {
		const { body } = render(WorshipHome, {
			props: { data: home({ week: { date: null } }) } as never
		});
		expect(body).toContain('The rota has nothing in the next few weeks');
		expect(body).not.toContain('/my/schedule/next?tab=order');
	});
});
