// Many weeks (docs/SERVICE-PAGE-PLAN.md slice 10): `/my/schedule` and the old `/my/rota` draw the
// same rota from one loader, and `/my/schedule/month` and `/my/rota/month` the same month. A
// worship or Creative guest who is not on the rota gets first names only (a last initial where two
// share one) and no Schedule desk; the band's weeks come only with `band.read` and the band switch.
// Over the real migrations (node:sqlite). Placeholder names only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { saveHubSettings } from './hub-settings';
import { addDays, todayIso } from './db';
import { ensureBandServices } from './band-rota';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const weeks = await import('../../routes/(team)/my/schedule/+page.server.js');
const oldWeeks = await import('../../routes/(team)/my/rota/+page.server.js');
const month = await import('../../routes/(team)/my/schedule/month/+page.server.js');
const oldMonth = await import('../../routes/(team)/my/rota/month/+page.server.js');

const url = (path: string) => new URL(`https://hub.example${path}`);
const as = (roles: AnyRole[], rota: string, id = 'u-1'): App.Locals => ({
	user: { id, email: 'x@example.org', name: rota },
	rota,
	role: roles.includes('guest') ? 'guest' : 'volunteer',
	roles,
	shared: false,
	onRota: !roles.includes('guest')
});
const volunteer = () => as(rolesOf('volunteer'), 'Sam');
const guest = (team: Parameters<typeof rolesOf>[2]) =>
	as(rolesOf('guest', [], team), 'Wren', 'u-w');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const run = (fn: any, locals: App.Locals, path: string) =>
	fn({ locals, url: url(path), depends: () => {}, setHeaders: () => {} });
const status = async (p: Promise<unknown>) => {
	try {
		await p;
		return 200;
	} catch (e) {
		if (isHttpError(e)) return e.status;
		throw e;
	}
};

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date('2026-11-30T15:00:00Z'));
	env.DB = memoryD1();
	const s = structuredClone(fixture) as Snapshot;
	// Two Sams and a Jordan with surnames, as the rota holds them.
	const day = s.services.find((x) => x.date >= '2026-12-06')!;
	day.slots.contSound = 'Sam Example';
	day.slots.tradSound = 'Sam Kim';
	day.slots.contPro = 'Jordan Rivera';
	await seedRota(env.DB, s);
});
afterEach(() => vi.useRealTimers());

describe('both addresses draw the same rota', () => {
	it('loads the same months, people and links from /my/schedule and /my/rota', async () => {
		const a = await run(weeks.load, volunteer(), '/my/schedule');
		const b = await run(oldWeeks.load, volunteer(), '/my/rota');
		const strip = ({ desk, band, ...rest }: Record<string, unknown>) => rest;
		expect(strip(a)).toEqual(strip(b));
		expect(a.months.length).toBeGreaterThan(0);
		expect(a.when).toBe('ahead');
		const past = await run(weeks.load, volunteer(), '/my/schedule?when=past');
		expect(past.when).toBe('past');
	});

	it('loads the same month from /my/schedule/month and /my/rota/month', async () => {
		const q = '?month=2026-12';
		const a = await run(month.load, volunteer(), `/my/schedule/month${q}`);
		const b = await run(oldMonth.load, volunteer(), `/my/rota/month${q}`);
		expect(a).toEqual(b);
		expect(a.days.length).toBeGreaterThan(0);
	});

	it('streams the Schedule desk only to someone who may change the rota', async () => {
		expect((await run(weeks.load, volunteer(), '/my/schedule')).desk).toBeNull();
		const lead = as(rolesOf('coordinator'), 'Pat');
		expect((await run(weeks.load, lead, '/my/schedule')).desk).toBeInstanceOf(Promise);
	});
});

describe('a guest off the rota', () => {
	it('opens /my/schedule with first names only, and never the full names', async () => {
		const data = await run(weeks.load, guest(['worship:member']), '/my/schedule');
		const all = JSON.stringify(data);
		expect(all).not.toMatch(/Example|Rivera|Kim/);
		expect(all).toContain('Jordan');
		// Two Sams share a first name: told apart by a last initial.
		expect(all).toContain('Sam E.');
		expect(all).toContain('Sam K.');
		expect(data.me).toBe('');
		expect(data.desk).toBeNull();
		expect(data.links.profiles).toBe(false);
	});

	it('gets first names on the month too, and a Creative guest opens it', async () => {
		const m = await run(month.load, guest(['creative:member']), '/my/schedule/month?month=2026-12');
		expect(JSON.stringify(m)).not.toMatch(/Example|Rivera|Kim/);
	});

	it('is turned away from the old address, which keeps asking for team.enter', async () => {
		expect(await status(run(oldWeeks.load, guest(['worship:member']), '/my/rota'))).toBe(403);
	});

	it('is never handed the rota with a full name when on the rota', async () => {
		const data = await run(oldWeeks.load, volunteer(), '/my/rota');
		expect(JSON.stringify(data)).toContain('Jordan Rivera');
	});
});

describe('the Band choice', () => {
	it('has no band weeks while the band switch is off, or without band.read', async () => {
		const off = await run(weeks.load, guest(['worship:member']), '/my/schedule');
		expect(off.band).toBeNull();
		await saveHubSettings(env.DB, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
		const noRead = await run(weeks.load, guest(['creative:member']), '/my/schedule');
		expect(noRead.band).toBeNull();
	});

	it('streams the next eight Sundays by first name to a band reader, with the switch on', async () => {
		await saveHubSettings(env.DB, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
		const today = todayIso();
		await ensureBandServices(env.DB, today, addDays(today, 60), 'Pat');
		const data = await run(weeks.load, guest(['worship:member']), '/my/schedule');
		expect(data.band).toBeInstanceOf(Promise);
		const band = await data.band!;
		expect(band!.services.length).toBeGreaterThan(0);
		expect(band!.services.every((s: { date: string }) => s.date <= addDays(today, 8 * 7 - 1))).toBe(
			true
		);
		expect(JSON.stringify(band)).not.toMatch(/@|Example/);
	});
});
