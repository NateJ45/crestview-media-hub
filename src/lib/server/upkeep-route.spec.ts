// /admin/feedback ("Hub upkeep") and its five parts over the real migrations: each part is in the
// page data only for the people who could open its old page, the four old addresses forward with
// their query under their old guard, the old actions are still exported and every action refuses a
// person without its capability. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { upkeepForward } from '#lib/leader-forwards.js';
import { UPKEEP_VIEWS, upkeepHref } from '#lib/upkeep-views.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveHubSettings } from './hub-settings';
import { sendFeedback } from './feedback';

// The adapter's `cloudflare:workers` reads its env from this global when the module loads,
// so set it before the routes are imported.
const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const route = await import('./upkeep-route.js');
const page = await import('../../routes/(admin)/admin/feedback/+page.server.js');
const old = {
	search: await import('../../routes/(admin)/admin/search/+page.server.js'),
	speed: await import('../../routes/(admin)/admin/speed/+page.server.js'),
	chat: await import('../../routes/(admin)/admin/chat/+page.server.js'),
	logs: await import('../../routes/(admin)/admin/logs/+page.server.js')
};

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
	staff: as(['guest', 'viewer']),
	editor: as(['volunteer', 'editor']),
	pastor: as(['guest', 'pastor']),
	worshipLead: as(['guest', 'worshipLead']),
	avLeader: as(['volunteer', 'coordinator']),
	creativeLead: as(['volunteer', 'creative:member', 'creative:lead']),
	admin: as(['volunteer', 'admin'])
};
const at = (q = '', p = '/admin/feedback') => new URL(`https://hub.example${p}${q}`);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) => fn({ url: at(), depends: () => {}, ...ev });
const status = async (fn: () => unknown) => {
	try {
		await fn();
		return 200;
	} catch (e) {
		return isHttpError(e) ? e.status : isRedirect(e) ? e.status : 0;
	}
};
const load = (who: App.Locals, q = '') => call(page.load, { locals: who, url: at(q) });
const post = (o: Record<string, string> = {}) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/x', { method: 'POST', body: f });
};
const chatOn = (on: boolean) =>
	saveHubSettings(env.DB, { teamChat: on } as never, 'test', 'Pat').then(() => {});

beforeEach(async () => {
	env.DB = memoryD1();
	await chatOn(true);
});

describe('who gets which part', () => {
	it('closes the page to people with no part', async () => {
		for (const who of [people.volunteer, people.staff, people.editor])
			expect(await status(() => load(who))).toBe(403);
	});

	it('gives an admin all five, feedback first', async () => {
		const d = await load(people.admin);
		expect(d.view).toBe('feedback');
		expect(d.views).toEqual([...UPKEEP_VIEWS]);
		expect('items' in d).toBe(true);
		for (const k of ['search', 'speed', 'chat', 'logs']) expect(k in d).toBe(false);
	});

	it('gives an AV leader all five', async () => {
		const d = await load(people.avLeader);
		expect(d.views).toEqual(['feedback', 'search', 'speed', 'chat', 'logs']);
	});

	it('gives a Creative leader feedback, speed and chat, not search or logs', async () => {
		const d = await load(people.creativeLead);
		expect(d.views).toEqual(['feedback', 'speed', 'chat']);
		expect(await status(() => load(people.creativeLead, '?show=search'))).toBe(403);
		expect(await status(() => load(people.creativeLead, '?show=logs'))).toBe(403);
	});

	it('gives a worship leader chat only, no menu, opening on it', async () => {
		const d = await load(people.worshipLead);
		expect(d.view).toBe('chat');
		expect(d.views).toEqual(['chat']);
		expect(d.chat.totals).toBeTruthy();
		for (const q of ['?show=feedback', '?show=speed', '?show=logs', '?show=search'])
			expect(await status(() => load(people.worshipLead, q))).toBe(403);
	});

	it('gives the pastor the logs only', async () => {
		const d = await load(people.pastor);
		expect(d.view).toBe('logs');
		expect(d.views).toEqual(['logs']);
		expect(d.logs.logs.problems).toEqual([]);
		for (const q of ['?show=feedback', '?show=speed', '?show=search', '?show=chat'])
			expect([403, 404]).toContain(await status(() => load(people.pastor, q)));
	});

	it('loads only the asked part', async () => {
		const s = await load(people.admin, '?show=search');
		expect(s.view).toBe('search');
		expect(Object.keys(s.search).sort()).toEqual(['gaps', 'guides', 'misses', 'reads', 'words']);
		expect('items' in s || 'speed' in s).toBe(false);
		const sp = await load(people.admin, '?show=speed');
		expect(sp.speed.report.total).toBe(0);
		const l = await load(people.admin, '?show=logs');
		expect(l.logs.backup).toBeTruthy();
		const c = await load(people.admin, '?show=chat');
		expect(c.chat.rooms).toBeTruthy();
		expect((await load(people.admin, '?show=nonsense')).view).toBe('feedback');
	});

	it('is a 404 for chat while team chat is off, as the old page was', async () => {
		await chatOn(false);
		expect(await status(() => load(people.worshipLead))).toBe(404);
		expect(await status(() => load(people.admin, '?show=chat'))).toBe(404);
		// The menu loses the part rather than failing the rest.
		const d = await load(people.admin);
		expect(d.views).toEqual(['feedback', 'search', 'speed', 'logs']);
	});

	it('keeps tour counts for people who had them (counts only)', async () => {
		const a = await load(people.admin);
		expect(a.tourCounts).not.toBeUndefined();
	});

	it('lists the stored feedback on the feedback part', async () => {
		await sendFeedback(env.DB, { person: 'Sam', name: 'Sam' }, {
			message: 'The rota page is slow on my phone',
			kind: 'idea',
			page: '/my'
		} as never);
		const d = await load(people.avLeader);
		expect(d.view === 'feedback' && d.items.length).toBe(1);
	});
});

describe('the old addresses', () => {
	it('forward with their query, the part always winning', () => {
		const u = (p: string) => new URL(`https://hub.example${p}`);
		expect(upkeepForward(u('/admin/search?x=1&show=zzz'), 'search')).toBe(
			'/admin/feedback?show=search&x=1'
		);
		expect(upkeepForward(u('/admin/logs?%2Fx=1'), 'logs')).toBe('/admin/feedback?show=logs');
		expect(upkeepForward(u('/admin/speed'), 'speed')).toBe('/admin/feedback?show=speed');
		expect(upkeepHref('feedback')).toBe('/admin/feedback');
		expect(upkeepHref('chat')).toBe('/admin/feedback?show=chat');
	});

	it('redirect (308) under the old guard and refuse who the old page refused', async () => {
		const cases = [
			['search', 'avLeader', 'search'],
			['speed', 'creativeLead', 'speed'],
			['chat', 'worshipLead', 'chat'],
			['logs', 'pastor', 'logs']
		] as const;
		for (const [k, who, show] of cases) {
			let r: unknown;
			try {
				call(old[k].load, { locals: people[who], url: at('?a=b', `/admin/${k}`) });
			} catch (e) {
				r = e;
			}
			expect(isRedirect(r) && r.status).toBe(308);
			expect(isRedirect(r) && r.location).toBe(`/admin/feedback?show=${show}&a=b`);
		}
		expect(await status(() => call(old.search.load, { locals: people.creativeLead }))).toBe(403);
		expect(await status(() => call(old.speed.load, { locals: people.pastor }))).toBe(403);
		expect(await status(() => call(old.chat.load, { locals: people.avLeader, url: at() }))).toBe(
			308
		);
		expect(await status(() => call(old.chat.load, { locals: people.pastor }))).toBe(403);
		expect(await status(() => call(old.logs.load, { locals: people.creativeLead }))).toBe(403);
	});
});

describe('the actions', () => {
	it('are exported on the new page and the old search and chat addresses', () => {
		expect(Object.keys(page.actions).sort()).toEqual(
			[
				'archive',
				'archiveWords',
				'ignore',
				'pin',
				'read',
				'saveWords',
				'startGuide',
				'state',
				'unhide'
			].sort()
		);
		expect(Object.keys(old.search.actions).sort()).toEqual(
			['archiveWords', 'ignore', 'pin', 'read', 'saveWords', 'startGuide'].sort()
		);
		expect(Object.keys(old.chat.actions)).toEqual(['unhide']);
	});

	it('refuse a person without the capability', async () => {
		const ev = (who: App.Locals) => ({
			locals: who,
			url: at(),
			request: post({ id: '1', words: 'a, b', miss: 'x' })
		});
		const feedback = ['state', 'archive'] as const;
		for (const a of feedback) {
			for (const who of [people.volunteer, people.staff, people.pastor, people.worshipLead])
				expect(await status(() => call(page.actions[a], ev(who)))).toBe(403);
		}
		const search = ['saveWords', 'archiveWords', 'pin', 'startGuide', 'ignore', 'read'] as const;
		for (const a of search) {
			for (const who of [
				people.volunteer,
				people.staff,
				people.editor,
				people.pastor,
				people.worshipLead,
				people.creativeLead
			])
				expect(await status(() => call(page.actions[a], ev(who)))).toBe(403);
		}
		for (const who of [people.volunteer, people.staff, people.avLeader, people.editor])
			expect(await status(() => call(page.actions.unhide, ev(who)))).toBe(
				who === people.avLeader ? 200 : 403
			);
	});

	it('still do their work for the right person', async () => {
		const before = await load(people.avLeader, '?show=search');
		const had = before.view === 'search' ? before.search.words.length : -1;
		const r = await call(page.actions.saveWords, {
			locals: people.avLeader,
			url: at(),
			request: post({ words: 'mic, microphone', room: '', job: '' })
		});
		expect(r.message).toBeTruthy();
		const d = await load(people.avLeader, '?show=search');
		expect(d.view === 'search' && d.search.words.length).toBe(had + 1);
		const gone = await call(old.search.actions.archiveWords, {
			locals: people.avLeader,
			url: at(),
			request: post({
				id:
					d.view === 'search'
						? d.search.words.find((w: { words: string }) => w.words.includes('mic'))!.id
						: ''
			})
		});
		expect(gone.message).toBeTruthy();
		const bad = await call(page.actions.unhide, {
			locals: people.creativeLead,
			url: at(),
			request: post({ id: 'zero' })
		});
		expect(bad.status).toBe(400);
	});
});
void route;
