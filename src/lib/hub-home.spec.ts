import { describe, expect, it } from 'vitest';
import { hubHome } from './hub-home';

describe('where the signed-in logo goes', () => {
	it('stays in the workspace you are in', () => {
		const coordinator = ['coordinator'] as const;
		// A leader leads from their own workspace (lead-nav.ts), so the logo goes home there.
		expect(hubHome(coordinator, '/admin/schedule')).toBe('/my');
		expect(hubHome(coordinator, '/my/schedule/next')).toBe('/my');
		expect(hubHome(coordinator, '/worship-team/news')).toBe('/worship-team');
		expect(hubHome(['volunteer'], '/wiki')).toBe('/my');
	});

	it('sends narrow grants to their own first page, never to a refusal', () => {
		expect(hubHome(['guest', 'viewer'], '/wiki')).toBe('/admin/staff');
		expect(hubHome(['volunteer', 'editor'], '/admin/courses')).toBe('/my');
		expect(hubHome(['volunteer', 'editor'], '/wiki')).toBe('/my');
		expect(hubHome(['guest', 'worshipLead'], '/wiki')).toBe('/worship-team');
		// A worship lead leads from the Worship workspace (lead-nav.ts).
		expect(hubHome(['guest', 'worshipLead'], '/admin/wiki')).toBe('/worship-team');
	});

	it('is the public home when nobody is signed in', () => {
		expect(hubHome([], '/wiki')).toBe('/');
		expect(hubHome(undefined, '/wiki')).toBe('/');
	});
});
