import { describe, expect, it } from 'vitest';
import type { AnyRole } from './capabilities';
import { barPlaces, homeWord, mainPlaces, newsHref, placeOf, railTools } from './main-nav';

const volunteer = ['volunteer', 'av:member'] as AnyRole[];
const lead = ['volunteer', 'av:member', 'av:lead', 'coordinator'] as AnyRole[];
const band = ['guest', 'worship:member'] as AnyRole[];
const staff = ['guest', 'viewer'] as AnyRole[];
const both = { helpOn: true, chatOn: true };

describe('the five places', () => {
	it('are the same for a volunteer and a leader', () => {
		const words = ['My Schedule', 'Services', 'Academy', 'People', 'Chat'];
		expect(mainPlaces(volunteer).map((p) => p.label)).toEqual(words);
		expect(mainPlaces(lead).map((p) => p.label)).toEqual(words);
	});
	it('a phone says Schedule, so five words fit', () => {
		expect(mainPlaces(volunteer).map((p) => p.short)).toEqual([
			'Schedule',
			'Services',
			'Academy',
			'People',
			'Chat'
		]);
	});
	it('the last one is the news alone while chat is off', () => {
		expect(mainPlaces(volunteer, false).at(-1)).toMatchObject({ label: 'News', href: '/my/news' });
	});
	it('the top bar has every place but chat, which is on the rail', () => {
		expect(barPlaces(lead).map((p) => p.id)).toEqual(['schedule', 'services', 'academy', 'people']);
	});
	it("someone only on the worship team reads the band's own news and schedule", () => {
		expect(newsHref(band)).toBe('/worship-team/news');
		expect(mainPlaces(band)[0]).toMatchObject({ label: 'My Schedule', href: '/worship-team' });
	});
	it('church staff start on a page that is no schedule, so it says Home', () => {
		expect(mainPlaces(staff)[0]).toMatchObject({ label: 'Home', short: 'Home' });
		expect(homeWord('/wiki')).toBe('Home');
		expect(homeWord('/my')).toBe('My Schedule');
	});
});

describe('the tools of the right rail', () => {
	it('are help, alerts, to-dos and chat for someone on a team', () => {
		expect(railTools(volunteer, both)).toEqual(['help', 'alerts', 'todos', 'chat']);
	});
	it('news stands in while chat is closed, and help goes with the tours', () => {
		expect(railTools(volunteer, { helpOn: false, chatOn: false })).toEqual([
			'alerts',
			'todos',
			'news'
		]);
	});
	it('a tool someone may not use is not there', () => {
		expect(railTools(staff, both)).not.toContain('todos');
		expect(railTools([], both)).toEqual(['help']);
	});
});

describe('placeOf', () => {
	const at = (path: string, roles = lead) => placeOf(roles, path);
	it('lights the place a page belongs to', () => {
		expect(at('/my')).toBe('schedule');
		expect(at('/my/availability')).toBe('schedule');
		expect(at('/my/schedule')).toBe('services');
		expect(at('/my/schedule/2026-12-20')).toBe('services');
		expect(at('/my/team/people')).toBe('people');
		expect(at('/my/learn/paths')).toBe('academy');
		expect(at('/my/chat/av')).toBe('chat');
		expect(at('/my/news')).toBe('chat');
	});
	it('says Tools and settings for the rest', () => {
		expect(at('/my/tools')).toBe('tools');
		expect(at('/my/gear')).toBe('tools');
		expect(at('/admin/all')).toBe('tools');
		expect(at('/admin/roles')).toBe('tools');
	});
	it("the full queue is My Schedule's", () => {
		expect(at('/admin')).toBe('schedule');
	});
});
