// The sound desk trainer's render set from R2: one versioned unit, a fallback when anything is
// missing, and the capability on the page and on every picture. Placeholder files only.
import { describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { deskImageKey, loadDeskSet } from './desk-set';
import { parseDeskArgs, planDeskImport } from '../../../scripts/desk-import-lib.mjs';

const enc = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
// Not a real picture: just the WebP header, enough for the checks.
const webp = new Uint8Array([82, 73, 70, 70, 4, 0, 0, 0, 87, 69, 66, 80, 0, 0]);

function bucket(files: Record<string, Uint8Array>) {
	const meta = (key: string) => ({
		size: files[key].length,
		httpEtag: `"${key}"`,
		httpMetadata: { contentType: key.endsWith('.webp') ? 'image/webp' : 'application/json' }
	});
	return {
		async head(key: string) {
			return files[key] ? meta(key) : null;
		},
		async get(key: string) {
			const b = files[key];
			if (!b) return null;
			return {
				...meta(key),
				body: new Blob([b as Uint8Array<ArrayBuffer>]).stream(),
				json: async () => JSON.parse(new TextDecoder().decode(b))
			};
		}
	} as unknown as R2Bucket;
}

const controls = {
	controls: [
		{
			id: 'ch01_fader',
			views: { 'operator-seat': { x: 0.1, y: 0.5, w: 0.05, h: 0.1, visible: true } }
		},
		{ id: 'other', views: { 'operator-seat': { x: 0.5, y: 0.5, w: 0.05, h: 0.1, visible: true } } }
	]
};
const good = () => ({
	'desk/current.json': enc({ version: 'v2' }),
	'desk/v2/set.json': enc({
		version: 'v2',
		views: ['top-down', 'operator-seat', 'hero'],
		variants: { light: ['operator-seat', 'rear-panel'], booth: ['top-down', 'hero'] }
	}),
	'desk/v2/controls.json': enc(controls),
	'desk/v2/operator-seat.webp': webp
});
const known = ['operator-seat', 'top-down', 'rear-panel'];
const keep = new Set(['ch01_fader']);

describe('loadDeskSet', () => {
	it('reads the version in use, its views in the trainer order and only the needed ids', async () => {
		const set = await loadDeskSet(bucket(good()), keep, known);
		expect(set).toEqual({
			version: 'v2',
			views: ['operator-seat', 'top-down'],
			// A twin counts only beside its own base picture.
			light: ['operator-seat'],
			booth: ['top-down'],
			boxes: {
				ch01_fader: {
					'operator-seat': { x: 0.1, y: 0.5, w: 0.05, h: 0.1, visible: true }
				}
			}
		});
	});
	it('falls back (null) when anything is missing or wrong, never a broken page', async () => {
		expect(await loadDeskSet(undefined, keep, known)).toBeNull();
		expect(await loadDeskSet(bucket({}), keep, known)).toBeNull();
		const drop = (key: string) => {
			const f: Record<string, Uint8Array> = good();
			delete f[key];
			return bucket(f);
		};
		expect(await loadDeskSet(drop('desk/v2/set.json'), keep, known)).toBeNull();
		expect(await loadDeskSet(drop('desk/v2/controls.json'), keep, known)).toBeNull();
		const bad = (key: string, body: Uint8Array) => bucket({ ...good(), [key]: body });
		expect(
			await loadDeskSet(bad('desk/current.json', enc({ version: '../x' })), keep, known)
		).toBeNull();
		expect(
			await loadDeskSet(bad('desk/v2/controls.json', new Uint8Array([123])), keep, known)
		).toBeNull();
		expect(
			await loadDeskSet(bad('desk/v2/set.json', enc({ views: ['hero'] })), keep, known)
		).toBeNull();
	});
	it('only ever names a picture inside a version folder', () => {
		expect(deskImageKey('v1', 'top-down.webp')).toBe('desk/v1/top-down.webp');
		expect(deskImageKey('v1', '../current.json')).toBeNull();
		expect(deskImageKey('v1', 'controls.json')).toBeNull();
		expect(deskImageKey('latest', 'top-down.webp')).toBeNull();
	});
});

describe('the route guards', () => {
	// No practice rounds yet: the page also reads how many rounds of the drill were played.
	const none = { prepare: () => ({ bind: () => ({ all: async () => ({ results: [] }) }) }) };
	const env: { MEDIA?: R2Bucket; DB: unknown } = { DB: none };
	(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
		env
	};
	const locals = (role: string | null, roles: string[] = role ? [role] : []) =>
		({
			role,
			roles,
			rota: role ? 'Pat' : null,
			user: role ? { id: 'u', email: 'pat@example.com' } : null,
			shared: false
		}) as unknown as App.Locals;
	const thrown = async (fn: () => unknown) => {
		try {
			await fn();
		} catch (e) {
			return e;
		}
		return null;
	};
	const url = (p: string) => new URL(`https://hub.example.org${p}`);

	it('lets the team in and keeps the worship-only readers and the signed out out', async () => {
		const { load } = await import('../../routes/(team)/my/learn/desk/+page.server');
		const run = (who: App.Locals) => load({ locals: who, url: url('/my/learn/desk') } as never);
		const out = await thrown(() => run(locals(null)));
		expect(isRedirect(out) && out.location).toBe('/sign-in?next=%2Fmy%2Flearn%2Fdesk');
		const worship = await thrown(() => run(locals('guest', ['guest', 'worship'])));
		expect(isHttpError(worship) && worship.status).toBe(403);
		env.MEDIA = undefined;
		expect(await run(locals('volunteer'))).toEqual({ set: null, plays: 0 });
	});
	it('guards every picture the same way and serves only files of a set', async () => {
		const { GET } = await import('../../routes/(team)/my/learn/desk/img/[version]/[file]/+server');
		env.MEDIA = bucket(good());
		const get = (who: App.Locals, version: string, file: string) =>
			thrown(() =>
				GET({
					locals: who,
					url: url(`/my/learn/desk/img/${version}/${file}`),
					params: { version, file }
				} as never)
			);
		const worship = await get(locals('guest', ['guest', 'worship']), 'v2', 'operator-seat.webp');
		expect(isHttpError(worship) && worship.status).toBe(403);
		expect(isRedirect(await get(locals(null), 'v2', 'operator-seat.webp'))).toBe(true);
		const missing = await get(locals('volunteer'), 'v2', 'top-down.webp');
		expect(isHttpError(missing) && missing.status).toBe(404);
		const sneaky = await get(locals('volunteer'), 'v2', 'controls.json');
		expect(isHttpError(sneaky) && sneaky.status).toBe(404);
		const res = (await GET({
			locals: locals('volunteer'),
			url: url('/my/learn/desk/img/v2/operator-seat.webp'),
			params: { version: 'v2', file: 'operator-seat.webp' }
		} as never)) as Response;
		expect(res.status).toBe(200);
		expect(res.headers.get('cache-control')).toMatch(/^private/);
	});
});

describe('the import script checks', () => {
	it('is a dry run by default and refuses --remote without --yes-remote', () => {
		expect(parseDeskArgs(['renders', '--version', 'v1']).mode).toBe('dry');
		expect(parseDeskArgs(['renders', '--version', 'v1', '--local']).mode).toBe('local');
		expect(parseDeskArgs(['renders', '--version', 'v1', '--remote']).errors.join()).toMatch(
			/--yes-remote/
		);
		expect(parseDeskArgs(['renders', '--version', 'latest']).errors.join()).toMatch(/--version/);
		expect(parseDeskArgs(['renders']).errors.length).toBeGreaterThan(0);
	});
	it('takes the known views only and wants every id the words need', () => {
		const plan = planDeskImport({
			files: [
				{ name: 'operator-seat.webp', bytes: webp },
				{ name: 'operator-seat-light.webp', bytes: webp },
				{ name: 'top-down.webp', bytes: new Uint8Array(20) },
				{ name: 'rear-panel-booth.webp', bytes: webp }
			],
			controls,
			knownViews: known,
			neededIds: ['ch01_fader']
		});
		expect(plan.views.map((v) => v.view)).toEqual(['operator-seat']);
		// The light twin rides with its base; a booth picture with no base picture is left out.
		expect(plan.twins.map((v) => v.name)).toEqual(['operator-seat-light.webp']);
		expect(plan.variants).toEqual({ light: ['operator-seat'], booth: [] });
		expect(plan.errors).toEqual(['top-down.webp is not a WebP picture.']);
		const lacking = planDeskImport({
			files: [{ name: 'operator-seat.webp', bytes: webp }],
			controls,
			knownViews: known,
			neededIds: ['ch01_fader', 'main_fader']
		});
		expect(lacking.errors.join()).toMatch(/main_fader/);
	});
});
