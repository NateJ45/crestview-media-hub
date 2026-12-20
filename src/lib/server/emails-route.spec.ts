// /admin/emails and its three views over the real migrations: each view is in the page data only
// for the people who could open its old page, a Creative-only leader gets the Creative previews and
// nothing else, the two old addresses forward with their query (the Creative `person` renamed), and
// the page's actions are still refused to anyone without `emails.edit`. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { emailsViewForward } from '#lib/leader-forwards.js';
import { memoryD1 } from './d1-sqlite.testutil';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const emailsPage = await import('../../routes/(admin)/admin/emails/+page.server.js');
const history = await import('../../routes/(admin)/admin/emails/history/+page.server.js');
const creative = await import('../../routes/(admin)/admin/creative/emails/+page.server.js');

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
const at = (q = '') => new URL(`https://hub.example/admin/emails${q}`);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) => fn({ url: at(), depends: () => {}, ...ev });
const status = async (fn: () => Promise<unknown>) => {
	try {
		await fn();
		return 200;
	} catch (e) {
		return isHttpError(e) ? e.status : isRedirect(e) ? e.status : 0;
	}
};
const load = (who: App.Locals, q = '') => call(emailsPage.load, { locals: who, url: at(q) });
const post = (o: Record<string, string> = {}) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/x', { method: 'POST', body: f });
};

beforeEach(() => {
	env.DB = memoryD1();
});

describe('who gets which view', () => {
	it('closes the page to people with none of the views', async () => {
		for (const who of [
			people.volunteer,
			people.pastor,
			people.staff,
			people.editor,
			people.worshipLead
		])
			expect(await status(() => load(who))).toBe(403);
	});

	it('gives an admin all three, the emails first', async () => {
		const d = await load(people.admin);
		expect(d.view).toBe('emails');
		expect(d.views).toEqual(['emails', 'history', 'creative']);
		expect(d.creativeOnly).toBe(false);
		expect('emails' in d && 'share' in d && 'mayManage' in d).toBe(true);
		expect('history' in d || 'creative' in d).toBe(false);
	});

	it('gives an AV leader the emails and the history, and not the Creative previews', async () => {
		const d = await load(people.avLeader);
		expect(d.views).toEqual(['emails', 'history']);
		const h = await load(people.avLeader, '?view=history');
		expect(h.view).toBe('history');
		expect(h.history.rows).toEqual([]);
		expect('emails' in h).toBe(false);
		expect(await status(() => load(people.avLeader, '?view=creative'))).toBe(404);
	});

	it('loads only the asked view for an admin', async () => {
		const c = await load(people.admin, '?view=creative');
		expect(c.view).toBe('creative');
		expect(c.creative.alerts).toEqual([]);
		expect('emails' in c || 'history' in c).toBe(false);
		const e = await load(people.admin, '?view=nonsense');
		expect(e.view).toBe('emails');
	});

	it('gives a Creative-only leader the Creative previews and nothing else', async () => {
		for (const q of ['', '?view=emails', '?view=history', '?view=creative']) {
			const d = await load(people.creativeLead, q);
			expect(d.view).toBe('creative');
			expect(d.views).toEqual(['creative']);
			expect(d.creativeOnly).toBe(true);
			expect('creative' in d).toBe(true);
			for (const k of ['emails', 'share', 'extra', 'history', 'preview', 'people'])
				expect(k in d).toBe(false);
		}
	});

	it('keeps the old query names apart: person is the emails picker, creativePerson the Creative one', async () => {
		const d = await load(people.admin, '?view=creative&person=Nobody&creativePerson=Nobody');
		expect(d.view === 'creative' && d.creative.person).toBe('');
	});
});

describe('the old addresses', () => {
	it('forward with their query, renaming the Creative person', () => {
		const u = (p: string) => new URL(`https://hub.example${p}`);
		expect(emailsViewForward(u('/admin/emails/history?x=1&view=zzz'), 'history')).toBe(
			'/admin/emails?view=history&x=1'
		);
		expect(emailsViewForward(u('/admin/creative/emails?person=Sam%20Ash'), 'creative')).toBe(
			'/admin/emails?view=creative&creativePerson=Sam+Ash'
		);
		expect(emailsViewForward(u('/admin/creative/emails?%2Fx=1'), 'creative')).toBe(
			'/admin/emails?view=creative'
		);
	});

	it('redirect (308) under the old guard', async () => {
		let r: unknown;
		try {
			call(history.load, { locals: people.avLeader, url: at('/history?a=b') });
		} catch (e) {
			r = e;
		}
		expect(isRedirect(r) && r.status).toBe(308);
		expect(isRedirect(r) && r.location).toBe('/admin/emails?view=history&a=b');
		expect(
			await status(async () =>
				call(creative.load, { locals: people.creativeLead, url: at('?person=Pat') })
			)
		).toBe(308);
		for (const who of [people.volunteer, people.pastor, people.staff, people.avLeader])
			expect(await status(async () => call(creative.load, { locals: who }))).toBe(404);
		for (const who of [people.volunteer, people.pastor, people.staff, people.creativeLead])
			expect(await status(async () => call(history.load, { locals: who }))).toBe(403);
	});
});

describe('the actions are unchanged', () => {
	it('refuse anyone without emails editing, a Creative leader included', async () => {
		for (const name of ['share', 'extra', 'test'] as const)
			for (const who of [people.volunteer, people.pastor, people.staff, people.creativeLead]) {
				expect(
					await status(() =>
						call(emailsPage.actions[name], { locals: who, request: post({ addresses: 'a@b.co' }) })
					)
				).toBe(403);
			}
	});

	it('still lets an admin save the extra addresses', async () => {
		const r = await call(emailsPage.actions.extra, {
			locals: people.admin,
			request: post({ addresses: 'pat@example.com' })
		});
		expect(r).toEqual({ extra: 'Saved.' });
	});
});
