// The sound desk trainer's 3D model in R2: whether a version has one, the team-only route that
// serves it, and the import script's checks. A tiny generated placeholder glb, never the model.
import { describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { desk3dAvailable } from './desk3d';
import { parseDesk3d } from '#lib/desk3d.js';
import {
	glbNodeNames,
	parseDesk3dArgs,
	planDesk3dImport
} from '../../../scripts/desk3d-import-lib.mjs';

/** A minimal GLB v2 with the given node names (no meshes, no buffers). */
function placeholderGlb(names: string[]): Uint8Array {
	const json = new TextEncoder().encode(
		JSON.stringify({ asset: { version: '2.0' }, nodes: names.map((name) => ({ name })) })
	);
	const pad = (4 - (json.length % 4)) % 4;
	const chunk = json.length + pad;
	const out = new Uint8Array(12 + 8 + chunk);
	const v = new DataView(out.buffer);
	v.setUint32(0, 0x46546c67, true);
	v.setUint32(4, 2, true);
	v.setUint32(8, out.length, true);
	v.setUint32(12, chunk, true);
	v.setUint32(16, 0x4e4f534a, true);
	out.set(json, 20);
	out.fill(0x20, 20 + json.length);
	return out;
}

const sidecar = {
	cameras: { 'operator-seat': { position: [0, 0.5, 0.8], target: [0, 0.05, 0], fov: 40 } },
	controls: [
		{
			node: 'ch01_fader',
			kind: 'fader',
			center: [0, 0, 0],
			radius: 0.02,
			view: 'operator-seat',
			axis: [0, 0, -1],
			range: [-0.05, 0.05],
			travel: 0.1
		},
		{ node: 'main_fader', kind: 'button', center: [0, 0, 0], radius: 0.02, view: null }
	]
};
const enc = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));

function bucket(files: Record<string, Uint8Array>) {
	const meta = (key: string) => ({
		size: files[key].length,
		httpEtag: `"${key}"`,
		httpMetadata: { contentType: key.endsWith('.gz') ? 'application/gzip' : 'application/json' }
	});
	return {
		async head(key: string) {
			return files[key] ? meta(key) : null;
		},
		async get(key: string) {
			const b = files[key];
			if (!b) return null;
			return { ...meta(key), body: new Blob([b as Uint8Array<ArrayBuffer>]).stream() };
		}
	} as unknown as R2Bucket;
}
const both = () => ({
	'desk/v5/3d/model.glb.gz': new Uint8Array([31, 139, 8, 0]),
	'desk/v5/3d/model.json': enc(sidecar)
});

describe('desk3dAvailable', () => {
	it('needs the model and the sidecar of that version', async () => {
		expect(await desk3dAvailable(bucket(both()), 'v5')).toBe(true);
		expect(await desk3dAvailable(bucket(both()), 'v4')).toBe(false);
		const half = both() as Record<string, Uint8Array>;
		delete half['desk/v5/3d/model.json'];
		expect(await desk3dAvailable(bucket(half), 'v5')).toBe(false);
		expect(await desk3dAvailable(undefined, 'v5')).toBe(false);
		expect(await desk3dAvailable(bucket(both()), null)).toBe(false);
	});
});

describe('the 3D route', () => {
	const env: { MEDIA?: R2Bucket } = {};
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
	const url = (p: string) => new URL(`https://hub.example.org${p}`);
	const get = async (who: App.Locals, version: string, file: string) => {
		const { GET } = await import('../../routes/(team)/my/learn/desk/3d/[version]/[file]/+server');
		try {
			return await GET({
				locals: who,
				url: url(`/my/learn/desk/3d/${version}/${file}`),
				params: { version, file }
			} as never);
		} catch (e) {
			return e;
		}
	};

	it('serves the team, gzipped and cached for a year, and nobody else', async () => {
		env.MEDIA = bucket(both());
		expect(isRedirect(await get(locals(null), 'v5', 'model.json'))).toBe(true);
		const worship = await get(locals('guest', ['guest', 'worship']), 'v5', 'model.json');
		expect(isRedirect(worship) || (isHttpError(worship) && worship.status === 403)).toBe(true);
		const res = (await get(locals('volunteer'), 'v5', 'model.glb.gz')) as Response;
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toBe('application/gzip');
		expect(res.headers.get('cache-control')).toBe('private, max-age=31536000, immutable');
		const side = (await get(locals('volunteer'), 'v5', 'model.json')) as Response;
		expect(parseDesk3d(await side.json())).not.toBeNull();
	});
	it('answers 404 for anything else or a version without a model', async () => {
		env.MEDIA = bucket(both());
		for (const [v, f] of [
			['v5', 'controls.json'],
			['v5', 'model.glb'],
			['v4', 'model.json'],
			['..', 'model.json']
		]) {
			const e = await get(locals('volunteer'), v, f);
			expect(isHttpError(e) && e.status).toBe(404);
		}
	});
});

describe('the 3D import checks', () => {
	it('is a dry run by default and refuses --remote without --yes-remote', () => {
		expect(parseDesk3dArgs(['out', '--version', 'v5']).mode).toBe('dry');
		expect(parseDesk3dArgs(['out', '--version', 'v5', '--local']).mode).toBe('local');
		expect(parseDesk3dArgs(['out', '--version', 'v5', '--remote']).errors.join()).toMatch(
			/--yes-remote/
		);
		expect(parseDesk3dArgs(['out', '--version', 'v5', '--remote', '--yes-remote']).mode).toBe(
			'remote'
		);
		expect(parseDesk3dArgs(['out', '--version', 'v5', '--yes-remote']).errors.length).toBe(1);
		expect(parseDesk3dArgs(['out']).errors.join()).toMatch(/--version/);
	});
	it('reads node names from a glb and turns away anything else', () => {
		expect(glbNodeNames(placeholderGlb(['a', 'b']))).toEqual(['a', 'b']);
		expect(glbNodeNames(new Uint8Array(40))).toBeNull();
		expect(glbNodeNames(new TextEncoder().encode('{"nodes":[]}'))).toBeNull();
	});
	it('wants every control the words need, in the model and the sidecar, and a small download', () => {
		const ok = planDesk3dImport({
			glb: placeholderGlb(['ch01_fader', 'main_fader', 'static_top_frame']),
			gzipped: 1_400_000,
			sidecar,
			parse: parseDesk3d,
			neededIds: ['ch01_fader', 'main_fader']
		});
		expect(ok.errors).toEqual([]);
		expect(ok).toMatchObject({ nodes: 3, controls: 2, cameras: ['operator-seat'] });
		const lacking = planDesk3dImport({
			glb: placeholderGlb(['ch01_fader']),
			gzipped: 9e6,
			sidecar: { ...sidecar, controls: [sidecar.controls[0]] },
			parse: parseDesk3d,
			neededIds: ['ch01_fader', 'main_fader']
		});
		expect(lacking.errors.join('\n')).toMatch(/model lacks 1 control node\(s\): main_fader/);
		expect(lacking.errors.join('\n')).toMatch(/sidecar lacks 1 control\(s\): main_fader/);
		expect(lacking.errors.join('\n')).toMatch(/9\.0 MB gzipped/);
		const junk = planDesk3dImport({
			glb: new Uint8Array(8),
			gzipped: 10,
			sidecar: {},
			parse: parseDesk3d,
			neededIds: []
		});
		expect(junk.errors).toHaveLength(2);
	});
});
