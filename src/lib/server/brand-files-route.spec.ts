// The brand kit's files shelf under the list editor (/admin/content/brand/[list]): the shelf is in the
// page data only for lists with a File field and only with 'brand.edit', the three new actions and the
// old page's three old ones all refuse anyone without it, the old address forwards with its query, and
// /admin/content/brand opens the first list with a 308. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { BRAND_LISTS } from '#lib/brand.js';
import { brandFilesForward } from '#lib/leader-forwards.js';
import { memoryD1 } from './d1-sqlite.testutil';

const env: { DB: ReturnType<typeof memoryD1>; MEDIA: R2Bucket } = {
	DB: null as never,
	MEDIA: null as never
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const listPage = await import('../../routes/(admin)/admin/content/brand/[list]/+page.server.js');
const oldFiles = await import('../../routes/(admin)/admin/content/brand/files/+page.server.js');
const brandIndex = await import('../../routes/(admin)/admin/content/brand/+page.server.js');
const layout = await import('../../routes/(admin)/admin/content/brand/+layout.server.js');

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
	viewer: as(['guest', 'viewer']),
	worshipLead: as(['guest', 'worshipLead']),
	editor: as(['volunteer', 'editor']),
	youthLead: as(['volunteer', 'youth:lead']),
	coordinator: as(['volunteer', 'coordinator']),
	creativeLead: as(['volunteer', 'creative:lead']),
	admin: as(['volunteer', 'admin'])
};
const cannot = ['volunteer', 'pastor', 'viewer', 'worshipLead', 'editor', 'youthLead'] as const;
const can = ['coordinator', 'creativeLead', 'admin'] as const;

const url = new URL('https://hub.example/admin/content/brand/logos');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) => fn({ url, depends: () => {}, ...ev });
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const post = (o: Record<string, string | File> = {}) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/x', { method: 'POST', body: f });
};
const status = async (fn: () => Promise<unknown> | unknown) => {
	try {
		const r = (await fn()) as { status?: number } | undefined;
		return r && typeof r === 'object' && 'status' in r && r.status ? r.status : 200;
	} catch (e) {
		return isHttpError(e) ? e.status : isRedirect(e) ? e.status : 0;
	}
};
const redirectOf = async (fn: () => unknown) => {
	try {
		await fn();
	} catch (e) {
		if (isRedirect(e)) return { status: e.status, to: e.location };
		throw e;
	}
	return null;
};

function memoryR2() {
	return {
		async put() {
			return {};
		}
	} as unknown as R2Bucket;
}

const withFile = BRAND_LISTS.find((l) => l.fields.some((f) => f.key === 'file'))!;
const withoutFile = BRAND_LISTS.find((l) => !l.fields.some((f) => f.key === 'file'))!;

async function addFile(name = 'logo.png') {
	const file = new File([PNG as BlobPart], name, { type: 'image/png' });
	return call(listPage.actions.fileUpload, {
		locals: people.admin,
		request: post({ file }),
		params: { list: withFile.key }
	});
}
const rowId = async () =>
	((await env.DB.prepare('SELECT id FROM brand_files').first()) as { id: string }).id;

beforeEach(() => {
	env.DB = memoryD1();
	env.MEDIA = memoryR2();
});

describe('the shelf in the list editor page', () => {
	it('is in the data of a list with a File field, for the people who may edit the kit', async () => {
		await addFile();
		for (const who of can) {
			const d = await call(listPage.load, { locals: people[who], params: { list: withFile.key } });
			expect(d.shelf.files.map((f: { name: string }) => f.name)).toEqual(['logo.png']);
			expect(d.shelf.archived).toEqual([]);
			// The File field offers it at once.
			const field = d.list.fields.find((f: { key: string }) => f.key === 'file');
			expect(field.options.map((o: { label: string }) => o.label)).toContain('logo.png');
		}
	});

	it('is left out for a list with no File field', async () => {
		const d = await call(listPage.load, {
			locals: people.admin,
			params: { list: withoutFile.key }
		});
		expect('shelf' in d && d.shelf).toBeFalsy();
	});

	it('is refused to everyone else, and the pane no longer lists Files', async () => {
		for (const who of cannot) {
			expect(
				await status(() =>
					call(listPage.load, { locals: people[who], params: { list: withFile.key } })
				)
			).toBe(403);
			expect(await status(() => call(layout.load, { locals: people[who] }))).toBe(403);
		}
		const pane = (await call(layout.load, { locals: people.admin })).pane;
		expect(pane.map((p: { key: string }) => p.key)).toEqual(BRAND_LISTS.map((l) => l.key));
	});
});

describe('the new actions', () => {
	it('add, put away and bring back a file for people who may edit the kit', async () => {
		await addFile();
		const id = await rowId();
		const ev = { locals: people.coordinator, params: { list: withFile.key } };
		const away = await call(listPage.actions.fileArchive, { ...ev, request: post({ id }) });
		expect(away.message).toMatch(/Put away/);
		let d = await call(listPage.load, { locals: people.admin, params: { list: withFile.key } });
		expect(d.shelf.files).toEqual([]);
		expect(d.shelf.archived).toHaveLength(1);
		const back = await call(listPage.actions.fileUnarchive, { ...ev, request: post({ id }) });
		expect(back.message).toBe('Brought back.');
		d = await call(listPage.load, { locals: people.admin, params: { list: withFile.key } });
		expect(d.shelf.files).toHaveLength(1);
	});

	it('refuse everyone without brand.edit, and bad input from people with it', async () => {
		await addFile();
		const id = await rowId();
		for (const who of cannot)
			for (const name of ['fileUpload', 'fileArchive', 'fileUnarchive'] as const)
				expect(
					await status(() =>
						call(listPage.actions[name], {
							locals: people[who],
							request: post({ id }),
							params: { list: withFile.key }
						})
					)
				).toBe(403);
		const empty = await call(listPage.actions.fileUpload, {
			locals: people.admin,
			request: post(),
			params: { list: withFile.key }
		});
		expect(empty.status).toBe(400);
		const bad = await call(listPage.actions.fileArchive, {
			locals: people.admin,
			request: post({ id: 'nope' }),
			params: { list: withFile.key }
		});
		expect(bad.status).toBe(400);
	});

	it('keep the list editor own actions (save, publish, restore, archive, unarchive)', () => {
		for (const k of ['save', 'publish', 'restore', 'archive', 'unarchive'])
			expect(listPage.actions).toHaveProperty(k);
	});
});

describe('the old files page', () => {
	it('forwards with a 308, keeping the query, to the Logos list files section', async () => {
		const u = new URL('https://hub.example/admin/content/brand/files?x=1&/foo=2');
		expect(brandFilesForward(u)).toBe('/admin/content/brand/logos?x=1#files');
		expect(brandFilesForward(new URL('https://hub.example/admin/content/brand/files'))).toBe(
			'/admin/content/brand/logos#files'
		);
		for (const who of can)
			expect(await redirectOf(() => call(oldFiles.load, { locals: people[who], url: u }))).toEqual({
				status: 308,
				to: '/admin/content/brand/logos?x=1#files'
			});
		for (const who of cannot)
			expect(await status(() => call(oldFiles.load, { locals: people[who], url: u }))).toBe(403);
	});

	it('keeps its old actions: one old post still works, each refuses without brand.edit', async () => {
		const file = new File([PNG as BlobPart], 'old.png', { type: 'image/png' });
		const r = await call(oldFiles.actions.upload, {
			locals: people.admin,
			request: post({ file })
		});
		expect(r.message).toMatch(/Added old.png/);
		const id = await rowId();
		expect(
			(await call(oldFiles.actions.archive, { locals: people.admin, request: post({ id }) }))
				.message
		).toMatch(/Put away/);
		expect(
			(await call(oldFiles.actions.unarchive, { locals: people.admin, request: post({ id }) }))
				.message
		).toBe('Brought back.');
		for (const who of cannot)
			for (const name of ['upload', 'archive', 'unarchive'] as const)
				expect(
					await status(() =>
						call(oldFiles.actions[name], { locals: people[who], request: post({ id }) })
					)
				).toBe(403);
	});
});

describe('/admin/content/brand', () => {
	it('opens the first list with a 308 for people who may edit, and is closed to the rest', async () => {
		for (const who of can)
			expect(await redirectOf(() => call(brandIndex.load, { locals: people[who] }))).toEqual({
				status: 308,
				to: '/admin/content/brand/logos'
			});
		for (const who of cannot)
			expect(await status(() => call(brandIndex.load, { locals: people[who] }))).toBe(403);
	});
});
