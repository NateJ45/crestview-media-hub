import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HUB_SCREENS, JOB_KEYS } from '#lib/blocks/types.js';
import { PREVIEW_NAMES, demoSunday, previewFixture } from './preview-fixture.js';

function strings(v: unknown, out: string[] = []): string[] {
	if (typeof v === 'string') out.push(v);
	else if (Array.isArray(v)) v.forEach((x) => strings(x, out));
	else if (v && typeof v === 'object') Object.values(v).forEach((x) => strings(x, out));
	return out;
}

describe('hub glimpse placeholder fixture', () => {
	const all = strings(previewFixture);

	it('has text for every screen', () => {
		expect(all.length).toBeGreaterThan(40);
	});

	it('holds no email address', () => {
		expect(all.some((s) => s.includes('@'))).toBe(false);
	});

	it('holds nothing that looks like a phone number or a full date', () => {
		for (const s of all) {
			expect(s).not.toMatch(/\d{3}[-. )]*\d{3,4}/);
			expect(s).not.toMatch(/\d{1,2}[/-]\d{1,2}[/-]\d{2,4}/);
			expect(s).not.toMatch(/\b(19|20)\d{2}\b/);
		}
	});

	it('names only the placeholder people', () => {
		const allowed = new Set<string>(PREVIEW_NAMES);
		const named = all.flatMap((s) =>
			[...s.matchAll(/\b(?:With|Shadow|Following) ([A-Z][a-z]+)/g)].map((m) => m[1])
		);
		expect(named.length).toBeGreaterThan(0);
		for (const n of named) expect(allowed.has(n)).toBe(true);
	});

	it('names only placeholders among who could cover', () => {
		for (const p of previewFixture.cover.people)
			expect((PREVIEW_NAMES as readonly string[]).includes(p.name)).toBe(true);
	});

	it('has a This Sunday checklist for every job', () => {
		for (const key of JOB_KEYS) {
			const j = previewFixture.jobs[key];
			expect(j, key).toBeTruthy();
			expect(j.arrive, key).toBeTruthy();
			expect(j.checklist.length, key).toBe(4);
		}
	});

	it('names, describes and gives an icon to every hub screen', () => {
		for (const s of HUB_SCREENS) {
			expect(previewFixture.names[s], s).toBeTruthy();
			expect(previewFixture.describe[s], s).toBeTruthy();
			expect(previewFixture.icons[s], s).toBeTruthy();
		}
	});

	it('counts the demo dates from the coming Sunday', () => {
		expect(demoSunday(0, new Date(2026, 11, 6, 12))).toBe('Sun 6 Dec');
		expect(demoSunday(0, new Date(2026, 11, 7, 12))).toBe('Sun 13 Dec');
		expect(demoSunday(4, new Date(2026, 11, 7, 12))).toBe('Sun 10 Jan');
	});

	it('imports nothing, and nothing from the server', () => {
		const src = readFileSync(new URL('./preview-fixture.ts', import.meta.url), 'utf8');
		expect(src).not.toMatch(/^\s*import\s/m);
		expect(src).not.toMatch(/from\s+['"][^'"]*server/);
	});

	it('shows five earned and four not-yet badges, two steps done, two ticked', () => {
		expect(previewFixture.badges.items.filter((b) => b.earned)).toHaveLength(5);
		expect(previewFixture.badges.items.filter((b) => !b.earned)).toHaveLength(4);
		expect(previewFixture.path.steps.filter((s) => s.state === 'done')).toHaveLength(2);
		expect(previewFixture.thisSunday.checklist.filter((c) => c.ticked)).toHaveLength(2);
	});
});
