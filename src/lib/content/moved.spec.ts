import { describe, expect, it } from 'vitest';
import { GET as getInvolved } from '../../routes/(public)/get-involved/+server';
import { GET as jobs } from '../../routes/(public)/jobs/+server';
import { GET as sunday } from '../../routes/(public)/sunday/+server';
import { GET as team } from '../../routes/(public)/team/+server';
import { MOVED, movedTo, type MovedPath } from './moved';
import { defaultPage } from './pages';

const handlers = { '/jobs': jobs, '/sunday': sunday, '/get-involved': getInvolved, '/team': team };

describe('moved public pages', () => {
	it('keeps the query, ahead of the section', () => {
		expect(movedTo('/jobs')).toBe('/#jobs');
		expect(movedTo('/jobs', '?from=email')).toBe('/?from=email#jobs');
		expect(movedTo('/team', '?next=%2Fmy')).toBe('/sign-in?next=%2Fmy');
	});

	it.each(Object.keys(MOVED) as MovedPath[])('%s answers 308', async (from) => {
		const url = new URL(`https://hub.example.test${from}?a=1`);
		let thrown: unknown;
		try {
			await handlers[from]({ url } as never);
		} catch (e) {
			thrown = e;
		}
		expect(thrown).toMatchObject({ status: 308, location: movedTo(from, '?a=1') });
	});

	it('only lands on sections the home page really has', () => {
		const ids = defaultPage('home').blocks.map((b) => b.id);
		for (const to of Object.values(MOVED)) {
			const hash = to.split('#')[1];
			if (hash) expect(ids).toContain(hash);
		}
	});
});
