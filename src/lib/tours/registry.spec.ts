// The registry is data, so it is checked as data: every target a step or tip names is on some
// element in the code (a renamed element cannot silently break a tour), and the copy keeps the
// house rules.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAPABILITY_NAMES } from '#lib/capabilities.js';
import { adminTours } from './data/admin.js';
import { tips, tours } from './registry.js';
import type { StepWords } from './types.js';

function sources(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const p = join(dir, name);
		if (statSync(p).isDirectory()) return p.endsWith(join('tours', 'data')) ? [] : sources(p);
		return /\.(svelte|ts)$/.test(name) && !name.endsWith('.spec.ts') ? [p] : [];
	});
}

/** Every key written into the code: `data-tour="a b"`, `tour="a"`, `tour: 'a'`,
 *  `lampTour={x ? 'a' : undefined}`, `data-tour={...'a'...}`. Never read from class names. */
function keysInCode(): Set<string> {
	const found = new Set<string>();
	const add = (words: string) => words.split(/\s+/).forEach((w) => w && found.add(w));
	for (const file of sources('src')) {
		const text = readFileSync(file, 'utf8');
		for (const m of text.matchAll(/(?:data-tour|\btour|[a-z]Tour)(?:="|: ')([a-z0-9 -]+)["']/g)) {
			add(m[1]);
		}
		for (const m of text.matchAll(/(?:data-tour|\btour|[a-z]Tour)(?:=\{|: )([^}]*)\}/g)) {
			for (const q of m[1].matchAll(/['`]([a-z0-9 -]+?)(?=['`$])/g)) add(q[1]);
		}
	}
	return found;
}

const inCode = keysInCode();
const words = tours.flatMap((t) =>
	t.steps.flatMap((s) => {
		const { narrow, ...base } = s;
		return [base, { ...base, ...narrow }].map((w: StepWords) => ({ id: t.id, ...w }));
	})
);

describe('tour registry', () => {
	it('every step target is a data-tour key somewhere in the code', () => {
		const missing = words.filter((w) => w.target && !inCode.has(w.target));
		expect(missing.map((w) => `${w.id}: ${w.target}`)).toEqual([]);
	});

	it('every tip target is a data-tour key somewhere in the code', () => {
		expect(tips.filter((t) => !inCode.has(t.target)).map((t) => t.target)).toEqual([]);
	});

	it('has one entry per id, with a real capability and one to seven steps', () => {
		expect(new Set(tours.map((t) => t.id)).size).toBe(tours.length);
		expect(new Set(tips.map((t) => t.id)).size).toBe(tips.length);
		for (const t of tours) {
			expect(CAPABILITY_NAMES, t.id).toContain(t.cap);
			expect(t.steps.length, t.id).toBeGreaterThan(0);
			expect(t.steps.length, t.id).toBeLessThanOrEqual(7);
			expect(t.version, t.id).toBeGreaterThanOrEqual(1);
			expect(t.routes.length, t.id).toBeGreaterThan(0);
			if (t.kind === 'welcome') expect(t.workspace, t.id).toBeTruthy();
		}
		for (const t of tips) expect(CAPABILITY_NAMES, t.id).toContain(t.cap);
	});

	it('gives every leader tour five to seven steps, with its own titles', () => {
		for (const t of adminTours) {
			// Needs you is the queue and nothing else (calmer hub step 3), so its tour is three steps.
			expect(t.steps.length, t.id).toBeGreaterThanOrEqual(t.id === 'admin-today' ? 3 : 5);
			expect(t.steps.length, t.id).toBeLessThanOrEqual(7);
		}
		for (const t of tours) {
			expect(new Set(t.steps.map((s) => s.title)).size, t.id).toBe(t.steps.length);
		}
	});

	it('invites a tap only where a tap changes nothing', () => {
		// Pages that email people or write the rota must never ask someone to press something:
		// only opening a cue tile and opening a help card are allowed.
		const invited = tours.flatMap((t) =>
			t.steps.filter((s) => s.advance).map((s) => `${t.id}:${s.target}`)
		);
		expect(invited).toEqual(['order:cue-tile', 'help-cards:help-cards']);
	});

	it('keeps the copy short: two sentences a step at most, no long dashes', () => {
		for (const w of [...words, ...tips]) {
			const sentences = w.body.split(/[.?!](?:\s|"|$)/).filter((s) => s.trim());
			expect(sentences.length, `${w.id}: ${w.body}`).toBeLessThanOrEqual(2);
			expect(w.body.length, w.body).toBeLessThanOrEqual(130);
			expect(`${w.title} ${w.body}`).not.toMatch(/[–—]/);
		}
	});

	it('every route a tour names is a page of the app', () => {
		const pages = new Set(
			sources('src/routes')
				.concat(walkPages('src/routes'))
				.filter((p) => p.endsWith('+page.svelte'))
				.map(
					(p) =>
						p
							.replaceAll('\\', '/')
							.replace('src/routes', '')
							.replace(/\/\([^)]+\)/g, '')
							.replace('/+page.svelte', '') || '/'
				)
		);
		for (const t of tours) for (const r of t.routes) expect(pages, `${t.id}: ${r}`).toContain(r);
	});
});

function walkPages(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
		e.isDirectory() ? walkPages(join(dir, e.name)) : [join(dir, e.name)]
	);
}
