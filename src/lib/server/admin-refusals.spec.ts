// Every form action and load under the leaders' area refuses a plain volunteer on the server:
// a redirect or a 403, never a write and never a page. Hiding a link is not a guard.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { rolesOf } from '#lib/capabilities.js';
import { memoryD1 } from './d1-sqlite.testutil';

const env: Record<string, unknown> = { DB: null, FORMS_IN_APP: 'on' };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const modules = import.meta.glob('../../routes/\\(admin\\)/**/+page.server.ts');

const volunteer = (): App.Locals => ({
	user: { id: 'u-pat', email: 'pat@example.org', name: 'Pat' },
	rota: 'Pat',
	role: 'volunteer',
	roles: rolesOf('volunteer'),
	shared: false,
	onRota: true
});

type Handler = (e: unknown) => Promise<unknown> | unknown;

function event(path: string) {
	const url = new URL(`https://hub.example${path}`);
	const fd = new FormData();
	return {
		locals: volunteer(),
		url,
		params: new Proxy({}, { get: () => 'x' }),
		request: new Request(url, { method: 'POST', body: fd }),
		cookies: { get: () => undefined, set() {}, delete() {} },
		route: { id: path },
		depends() {},
		untrack: <T>(f: () => T) => f(),
		setHeaders() {},
		fetch: async () => new Response('{}'),
		getClientAddress: () => '127.0.0.1',
		platform: { env },
		parent: async () => ({})
	};
}

async function outcome(h: Handler, path: string): Promise<'refused' | 'ok' | string> {
	try {
		const r = (await h(event(path))) as { status?: number } | undefined;
		if (r && typeof r === 'object' && 'status' in r && (r.status === 403 || r.status === 401))
			return 'refused';
		return 'ok';
	} catch (e) {
		if (isRedirect(e)) return 'refused';
		if (isHttpError(e))
			return e.status === 403 || e.status === 401 || e.status === 404
				? 'refused'
				: `http ${e.status}`;
		return `threw ${(e as Error)?.message?.slice(0, 80)}`;
	}
}

// Open to a plain volunteer on purpose: sending or withdrawing a media request (`requests.send`),
// and the read-only worship file list (`worship.read`). The Rota setup job and marks forms answer
// 400 to a form that names no team before they can ask which team to check; with a team they are
// refused (setup-route.spec.ts).
const OPEN = new Set([
	'action /admin/requests?/send',
	'action /admin/requests?/withdraw',
	'action /admin/setup?/job',
	'action /admin/setup?/marks',
	'action /admin/setup/jobs?/job',
	'action /admin/setup/jobs?/marks',
	'load /admin/worship'
]);

describe('the leaders area refuses someone with no leader capability', () => {
	beforeEach(() => {
		env.DB = memoryD1();
	});
	it('loads and actions', async () => {
		const bad: string[] = [];
		let loads = 0;
		let acts = 0;
		expect(Object.keys(modules).length).toBeGreaterThan(80);
		for (const [file, load] of Object.entries(modules)) {
			const path =
				file
					.replace('../../routes/(admin)', '')
					.replace('/+page.server.ts', '')
					.replace(/\[[^\]]+\]/g, 'x') || '/';
			const mod = (await load()) as { load?: Handler; actions?: Record<string, Handler> };
			if (mod.load) {
				loads++;
				const o = await outcome(mod.load, path);
				if (o !== 'refused' && !OPEN.has(`load ${path}`)) bad.push(`load ${path}: ${o}`);
			}
			for (const [name, h] of Object.entries(mod.actions ?? {})) {
				acts++;
				const o = await outcome(h, path);
				if (o !== 'refused' && !OPEN.has(`action ${path}?/${name}`))
					bad.push(`action ${path}?/${name}: ${o}`);
			}
		}
		expect(loads).toBeGreaterThan(80);
		expect(acts).toBeGreaterThan(300);
		expect(bad).toEqual([]);
	}, 120000);
});
