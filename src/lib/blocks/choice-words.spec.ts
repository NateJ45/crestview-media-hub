// The page editor speaks plainly: no code word among the choices, and a style shows only the
// fields it draws, without ever hiding words a page is using.
import { describe, expect, it } from 'vitest';
import { defaultPage, PAGE_SLUGS } from '#lib/content/pages/index.js';
import { choiceWords } from './edit';
import { BLOCKS, type Field } from './registry';

const walk = (fields: Field[], at: string, each: (f: Field, at: string) => void) => {
	for (const f of fields) {
		if (f.elsewhere) continue;
		each(f, at);
		walk(f.of ?? [], `${at}.${f.name}`, each);
	}
};

describe('choiceWords', () => {
	it('has plain words for every choice', () => {
		const bare: string[] = [];
		for (const [type, spec] of Object.entries(BLOCKS))
			walk(spec.fields, type, (f, at) => {
				for (const o of f.options ?? [])
					if (o && choiceWords(o, f.name) === o && !/^[A-Z]/.test(o))
						bare.push(`${at}.${f.name}: ${o}`);
			});
		expect(bare).toEqual([]);
	});
});

describe('the fields of a style', () => {
	it('names only styles the section has', () => {
		const wrong: string[] = [];
		for (const [type, spec] of Object.entries(BLOCKS)) {
			const has = spec.fields.find((f) => f.name === 'variant')?.options ?? [];
			walk(spec.fields, type, (f, at) => {
				for (const s of [...(f.styles ?? []), ...Object.keys(f.labels ?? {})])
					if (!has.includes(s)) wrong.push(`${at}.${f.name}: ${s}`);
			});
		}
		expect(wrong).toEqual([]);
	});

	it('never hides words a built-in page shows', () => {
		const lost: string[] = [];
		const full = (v: unknown) =>
			Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && v !== '';
		const look = (obj: Record<string, unknown>, fields: Field[], style: string, at: string) => {
			for (const f of fields) {
				if (f.styles && !f.styles.includes(style) && full(obj[f.name]))
					lost.push(`${at}.${f.name}`);
				if (f.kind === 'items' && Array.isArray(obj[f.name]))
					for (const it of obj[f.name] as Record<string, unknown>[])
						look(it, f.of ?? [], style, `${at}.${f.name}`);
			}
		};
		for (const slug of PAGE_SLUGS)
			for (const b of defaultPage(slug).blocks) {
				// A page top keeps its other styles' words on purpose, so switching back loses nothing.
				if (b.type === 'hero') continue;
				const obj = b as unknown as Record<string, unknown>;
				look(obj, BLOCKS[b.type].fields, String(obj.variant ?? ''), `${slug}/${b.id}`);
			}
		expect([...new Set(lost)]).toEqual([]);
	});
});
