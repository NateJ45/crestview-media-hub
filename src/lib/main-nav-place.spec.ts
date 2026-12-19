import { describe, expect, it } from 'vitest';
import type { AnyRole } from './capabilities';
import { mainPlaces, newsHref, placeOf, servicesTabs } from './main-nav';

const volunteer = ['volunteer', 'av:member'] as AnyRole[];
const lead = ['volunteer', 'av:member', 'av:lead', 'coordinator'] as AnyRole[];

describe('the four places', () => {
	it('are Home, Services, Academy and Chat, for a volunteer and a leader alike', () => {
		const words = ['Home', 'Services', 'Academy', 'Chat'];
		expect(mainPlaces(volunteer).map((p) => p.label)).toEqual(words);
		expect(mainPlaces(lead).map((p) => p.label)).toEqual(words);
	});
	it('the last one is the news alone while chat is off', () => {
		expect(mainPlaces(volunteer, false).at(-1)).toMatchObject({ label: 'News', href: '/my/news' });
	});
	it('Services holds the dates and the people', () => {
		expect(servicesTabs(volunteer).map((t) => t.label)).toEqual(['Dates', 'People']);
	});
	it("someone only on the worship team reads the band's own news", () => {
		expect(newsHref(['guest', 'worship:member'] as AnyRole[])).toBe('/worship-team/news');
	});
});

describe('placeOf', () => {
	const at = (path: string, roles = lead) => placeOf(roles, path);
	it('lights the place a page belongs to', () => {
		expect(at('/my')).toBe('home');
		expect(at('/my/schedule')).toBe('services');
		expect(at('/my/schedule/2026-12-20')).toBe('services');
		expect(at('/my/team/people')).toBe('services');
		expect(at('/my/learn/paths')).toBe('academy');
		expect(at('/my/chat/av')).toBe('chat');
		expect(at('/my/news')).toBe('chat');
	});
	it('lights Tools and settings for the rest', () => {
		expect(at('/my/tools')).toBe('tools');
		expect(at('/my/gear')).toBe('tools');
		expect(at('/admin/all')).toBe('tools');
		expect(at('/admin/roles')).toBe('tools');
	});
	it("the full queue is Home's", () => {
		expect(at('/admin')).toBe('home');
	});
});
