// The Needs you page and the rail's count are one list: a row the page draws is a row the count
// counts. The licence reminder is put away with its page (sunday-shelf.ts PUT_AWAY), so the page
// reads none either. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { rolesOf } from '#lib/capabilities.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const { createLicence } = await import('./licensing');
const { needsItems } = await import('./rail');
const { todayIso } = await import('./db');
const needs = await import('../../routes/(admin)/admin/+page.server.js');

const avLead = rolesOf('coordinator');
const locals = (): App.Locals => ({
	user: { id: 'u-pat', email: 'pat@example.org', name: 'Pat Kim' },
	rota: 'Pat Kim',
	role: 'coordinator',
	roles: avLead,
	shared: false,
	onRota: true
});

beforeEach(async () => {
	env.DB = memoryD1();
	await seedRota(env.DB);
});

describe('Needs you page and count agree', () => {
	it('leaves a due licence out of the page, as the count does, while the licences page is put away', async () => {
		const today = todayIso();
		await createLicence(env.DB, 'Pat', {
			name: 'Sample licence',
			covers: 'Slides',
			renewsOn: today,
			keptBy: 'Sam',
			link: ''
		});
		const d = await needs.load({
			url: new URL('https://hub.example/admin'),
			locals: locals(),
			depends: () => {},
			params: {}
		} as never);
		expect(
			(await needsItems({}, env.DB, avLead, today)).some((i) => i.id.includes('licence'))
		).toBe(false);
		expect((d as { licences: unknown[] }).licences).toEqual([]);
	});
});
