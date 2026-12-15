import { describe, expect, it } from 'vitest';
import { GET as getInvolved } from '../../routes/(public)/get-involved/+server';
import { GET as jobs } from '../../routes/(public)/jobs/+server';
import { GET as sunday } from '../../routes/(public)/sunday/+server';
import { GET as team } from '../../routes/(public)/team/+server';
import { GET as sing } from '../../routes/(public)/sing/+server';
import { GET as band } from '../../routes/(public)/band/+server';
import { GET as choir } from '../../routes/(public)/choir/+server';
import { GET as worshipOrder } from '../../routes/(public)/worship/order/+server';
import { GET as worshipNews } from '../../routes/(public)/worship/news/+server';
import { GET as worshipFile } from '../../routes/(public)/worship/[id]/+server';
import {
	AV_HASHES,
	AV_INSIDE,
	HOME_GONE_HASHES,
	MOVED,
	avHashTo,
	movedTo,
	type MovedPath
} from './moved';
import { defaultPage } from './pages';

const handlers = {
	'/jobs': jobs,
	'/sunday': sunday,
	'/get-involved': getInvolved,
	'/team': team,
	'/sing': sing,
	'/band': band,
	'/choir': choir
};

describe('moved public pages', () => {
	it('keeps the query, ahead of the section', () => {
		expect(movedTo('/jobs')).toBe('/av#jobs');
		expect(movedTo('/jobs', '?from=email')).toBe('/av?from=email#jobs');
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

	it('only lands on sections the page really has', () => {
		const idsOf = (path: string) =>
			defaultPage(path === '/av' ? 'av' : 'home').blocks.map((b) => b.id);
		for (const to of Object.values(MOVED)) {
			const [path, hash] = to.split('#');
			if (hash) expect(idsOf(path)).toContain(hash);
		}
	});

	it('forwards every old home section of the AV story to /av, and nothing home still has', () => {
		const av = defaultPage('av').blocks.map((b) => b.id);
		const home = defaultPage('home').blocks.map((b) => b.id);
		for (const id of AV_HASHES) {
			expect(av).toContain(AV_INSIDE[id] ?? id);
			expect(home).not.toContain(id);
			expect(avHashTo(id)).toBe(`/av#${id}`);
		}
		expect(avHashTo('jobs', '?from=email')).toBe('/av?from=email#jobs');
		expect(avHashTo('join')).toBeNull();
		expect(avHashTo('teams')).toBeNull();
	});

	it('sends the removed home sections somewhere sensible', () => {
		expect(avHashTo('pictures')).toBe('/creative#gallery');
		expect(avHashTo('pictures', '?from=email')).toBe('/creative?from=email#gallery');
		expect(avHashTo('numbers')).toBeNull();
		const home = defaultPage('home').blocks.map((b) => b.id);
		for (const id of Object.keys(HOME_GONE_HASHES)) expect(home).not.toContain(id);
	});

	describe('the Worship workspace moved to /worship-team', () => {
		const run = async (fn: (e: never) => unknown, path: string, params = {}) => {
			const url = new URL(`https://hub.example.test${path}`);
			try {
				await fn({ url, params } as never);
			} catch (e) {
				return e;
			}
		};

		it('sends the old children on for good, with the query', async () => {
			expect(await run(worshipOrder, '/worship/order?a=1')).toMatchObject({
				status: 308,
				location: '/my/schedule/next?a=1&tab=order'
			});
			expect(await run(worshipNews, '/worship/news')).toMatchObject({
				status: 308,
				location: '/worship-team/news'
			});
			expect(await run(worshipFile, '/worship/abc123?download', { id: 'abc123' })).toMatchObject({
				status: 308,
				location: '/worship-team/abc123?download'
			});
		});

		it('keeps the flyer words landing on the public page', () => {
			expect(movedTo('/sing', '?a=1')).toBe('/worship?a=1');
		});
	});
});
