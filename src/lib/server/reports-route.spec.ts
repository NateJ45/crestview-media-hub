// /admin/report and its three parts over the real migrations: each part is in the page data only
// for the people who could open its old page, church staff keep the report and gain nothing, a
// Creative-only leader gets Creative health and no menu, the old addresses forward with their query
// (the health view switch renamed), and the old actions still refuse anyone without the capability.
// Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { creativeHealthForward, healthForward, songsForward } from '#lib/leader-forwards.js';
import { memoryD1 } from './d1-sqlite.testutil';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const reportPage = await import('../../routes/(admin)/admin/report/+page.server.js');
const healthOld = await import('../../routes/(admin)/admin/health/+page.server.js');
const creativeOld = await import('../../routes/(admin)/admin/creative/health/+page.server.js');
const songsOld = await import('../../routes/(admin)/admin/songs/+page.server.js');

const as = (roles: AnyRole[]): App.Locals => ({
	user: { id: 'u1', email: 'pat@example.com', name: 'Pat' },
	rota: 'Pat',
	role: roles.includes('admin')
		? 'admin'
		: roles.includes('coordinator')
			? 'coordinator'
			: 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const people = {
	volunteer: as(['volunteer']),
	pastor: as(['guest', 'pastor']),
	staff: as(['guest', 'viewer']),
	editor: as(['volunteer', 'editor']),
	worshipLead: as(['guest', 'worshipLead']),
	avLeader: as(['volunteer', 'coordinator']),
	creativeLead: as(['volunteer', 'creative:member', 'creative:lead']),
	admin: as(['volunteer', 'admin'])
};
const at = (path: string, q = '') => new URL(`https://hub.example${path}${q}`);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) => fn({ depends: () => {}, ...ev });
const status = async (fn: () => Promise<unknown>) => {
	try {
		await fn();
		return 200;
	} catch (e) {
		return isHttpError(e) ? e.status : isRedirect(e) ? e.status : 0;
	}
};
const load = (who: App.Locals, q = '') =>
	call(reportPage.load, { locals: who, url: at('/admin/report', q) });
const post = (o: Record<string, string> = {}) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/x', { method: 'POST', body: f });
};
const redirectTo = async (fn: () => Promise<unknown>) => {
	try {
		await fn();
	} catch (e) {
		if (isRedirect(e)) return { status: e.status, to: e.location };
		throw e;
	}
	return null;
};

beforeEach(() => {
	env.DB = memoryD1();
});

describe('who gets which part', () => {
	it('closes the page to people with none of the parts', async () => {
		for (const who of [people.volunteer, people.editor, people.worshipLead])
			expect(await status(() => load(who))).toBe(403);
	});

	it('gives church staff the report and nothing else, with no menu', async () => {
		const d = await load(people.staff);
		expect(d.show).toBe('report');
		expect(d.shows).toEqual(['report']);
		expect('rows' in d && 'misses' in d && 'reach' in d).toBe(true);
		for (const q of ['?show=health', '?show=health&team=creative', '?show=songs']) {
			const s = await load(people.staff, q);
			expect(s.show).toBe('report');
			expect('health' in s || 'creativeHealth' in s || 'songs' in s).toBe(false);
		}
	});

	it('gives an admin all three, the report first, and both teams', async () => {
		const d = await load(people.admin);
		expect(d.show).toBe('report');
		expect(d.shows).toEqual(['report', 'health', 'songs']);
		expect(d.teams).toEqual(['av', 'creative']);
		expect('health' in d || 'songs' in d || 'creativeHealth' in d).toBe(false);
	});

	it('loads only the asked part for an admin', async () => {
		const h = await load(people.admin, '?show=health');
		expect(h.show === 'health' && 'health' in h && h.health.goal !== undefined).toBe(true);
		expect('rows' in h || 'songs' in h || 'creativeHealth' in h).toBe(false);
		const c = await load(people.admin, '?show=health&team=creative');
		expect(
			c.show === 'health' && 'creativeHealth' in c && c.creativeHealth.bench.length
		).toBeTruthy();
		expect('health' in c).toBe(false);
		const s = await load(people.admin, '?show=songs&from=2026-01-01&to=2026-06-30');
		expect(s.show === 'songs' && s.songs.from).toBe('2026-01-01');
		expect(s.show === 'songs' && s.songs.to).toBe('2026-06-30');
		const n = await load(people.admin, '?show=nonsense');
		expect(n.show).toBe('report');
	});

	it('gives an AV leader the report, AV health and the song log, and not Creative health', async () => {
		const d = await load(people.avLeader);
		expect(d.shows).toEqual(['report', 'health', 'songs']);
		expect(d.teams).toEqual(['av']);
		const h = await load(people.avLeader, '?show=health');
		expect(h.team).toBe('av');
		expect('health' in h).toBe(true);
		expect(await status(() => load(people.avLeader, '?show=health&team=creative'))).toBe(404);
	});

	it('gives a pastor the report and both health views, and not the song log', async () => {
		const d = await load(people.pastor);
		expect(d.shows).toEqual(['report', 'health']);
		expect(d.teams).toEqual(['av', 'creative']);
		expect((await load(people.pastor, '?show=health&team=creative')).show).toBe('health');
		expect(await status(() => load(people.pastor, '?show=songs'))).toBe(403);
	});

	it('gives a Creative-only leader Creative health and nothing else, with no menu', async () => {
		for (const q of ['', '?show=report', '?show=songs', '?show=health', '?show=health&team=av']) {
			const d = await load(people.creativeLead, q);
			expect(d.show).toBe('health');
			expect(d.shows).toEqual(['health']);
			expect(d.teams).toEqual(['creative']);
			expect('creativeHealth' in d).toBe(true);
			for (const k of ['health', 'rows', 'misses', 'reach', 'songs']) expect(k in d).toBe(false);
		}
	});
});

describe('the old addresses', () => {
	it('forward with their query, the health view switch renamed', () => {
		expect(healthForward(at('/admin/health'))).toBe('/admin/report?show=health');
		expect(healthForward(at('/admin/health', '?view=planning&year=2025&/goal'))).toBe(
			'/admin/report?show=health&healthView=planning&year=2025'
		);
		expect(creativeHealthForward(at('/admin/creative/health'))).toBe(
			'/admin/report?show=health&team=creative'
		);
		expect(songsForward(at('/admin/songs', '?from=2026-01-01&to=2026-06-30'))).toBe(
			'/admin/report?show=songs&from=2026-01-01&to=2026-06-30'
		);
	});

	it('answer 308 under the old guard and refuse the rest', async () => {
		const run = (m: { load: unknown }, who: App.Locals, path: string, q = '') =>
			redirectTo(() => call(m.load, { locals: who, url: at(path, q) }));
		expect(await run(healthOld, people.avLeader, '/admin/health', '?view=planning')).toEqual({
			status: 308,
			to: '/admin/report?show=health&healthView=planning'
		});
		expect(await run(healthOld, people.pastor, '/admin/health')).toMatchObject({ status: 308 });
		expect(await run(creativeOld, people.creativeLead, '/admin/creative/health')).toEqual({
			status: 308,
			to: '/admin/report?show=health&team=creative'
		});
		expect(
			await run(songsOld, people.admin, '/admin/songs', '?from=2026-01-01&to=2026-02-01')
		).toEqual({
			status: 308,
			to: '/admin/report?show=songs&from=2026-01-01&to=2026-02-01'
		});
		const refused = (m: { load: unknown }, who: App.Locals, p: string) =>
			status(() => call(m.load, { locals: who, url: at(p) }));
		expect(await refused(healthOld, people.staff, '/admin/health')).toBe(403);
		expect(await refused(healthOld, people.creativeLead, '/admin/health')).toBe(403);
		expect(await refused(creativeOld, people.avLeader, '/admin/creative/health')).toBe(404);
		expect(await refused(songsOld, people.pastor, '/admin/songs')).toBe(403);
	});
});

describe('actions', () => {
	const act = (a: unknown, name: string, who: App.Locals, o: Record<string, string> = {}) =>
		status(() =>
			(a as Record<string, (e: unknown) => Promise<unknown>>)[name]({
				request: post(o),
				locals: who,
				url: at('/admin/report')
			})
		);
	const results = (a: unknown, name: string, who: App.Locals, o: Record<string, string> = {}) =>
		(a as Record<string, (e: unknown) => Promise<{ status: number }>>)[name]({
			request: post(o),
			locals: who,
			url: at('/admin/report')
		});

	it('refuse people without the capability, on the new page and the old addresses', async () => {
		const mine = reportPage.actions;
		for (const name of ['goal', 'decision', 'archiveDecision'])
			for (const who of [people.volunteer, people.staff, people.creativeLead, people.worshipLead])
				expect(await act(mine, name, who)).toBe(403);
		for (const name of [
			'log',
			'suggest',
			'saveSong',
			'archiveSong',
			'unarchiveSong',
			'removeUse',
			'restoreUse'
		])
			for (const who of [people.volunteer, people.staff, people.pastor, people.editor])
				expect(await act(mine, name, who)).toBe(403);
		expect(await act(healthOld.actions, 'goal', people.volunteer)).toBe(403);
		expect(await act(songsOld.actions, 'removeUse', people.staff)).toBe(403);
	});

	it('still work for the right leader, from both addresses', async () => {
		const gone = await results(songsOld.actions, 'archiveSong', people.avLeader, { id: 'nope' });
		expect(gone.status).toBe(404);
		const gone2 = await results(reportPage.actions, 'archiveSong', people.admin, { id: 'nope' });
		expect(gone2.status).toBe(404);
		const bad = await results(reportPage.actions, 'archiveDecision', people.avLeader, {
			id: 'nope'
		});
		expect(bad.status).toBe(404);
		const logged = await results(reportPage.actions, 'log', people.avLeader, { title: '' });
		expect(logged.status).toBe(400);
	});
});
