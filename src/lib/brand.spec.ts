import { describe, expect, it } from 'vitest';
import {
	BRAND_LISTS,
	DEFAULT_BRAND_KIT,
	brandFileHref,
	cleanItems,
	defaultItems,
	fieldsWithFiles,
	inkOn,
	normaliseHex,
	readBrandItems,
	readBrandKit,
	validateBrandItems
} from './brand';

const FILE = 'a'.repeat(32);
const files = [{ id: FILE, name: 'logo.png' }];

describe('brand defaults', () => {
	it('are placeholder content: colours, fonts, do and don’t and voice all have lines', () => {
		for (const k of ['colours', 'fonts', 'examples', 'voice'] as const)
			expect(DEFAULT_BRAND_KIT[k].length).toBeGreaterThan(0);
		// No real church content in the repo: logos and templates start empty.
		expect(DEFAULT_BRAND_KIT.logos).toEqual([]);
		expect(DEFAULT_BRAND_KIT.templates).toEqual([]);
	});
	it('are always valid lists', () => {
		for (const l of BRAND_LISTS) {
			const c = validateBrandItems(l.key, defaultItems(l.key), files);
			expect(c.ok, l.key).toBe(true);
		}
	});
	it('fonts link out and never hold a font file', () => {
		for (const f of DEFAULT_BRAND_KIT.fonts) expect(String(f.url)).toMatch(/^https:\/\//);
	});
	it('use no em-dashes in what people read', () => {
		expect(JSON.stringify(DEFAULT_BRAND_KIT)).not.toContain('—');
	});
});

describe('colours', () => {
	it('normalises hex codes', () => {
		expect(normaliseHex('1f4e79')).toBe('#1F4E79');
		expect(normaliseHex('#abc')).toBe('#AABBCC');
		expect(normaliseHex('#12345')).toBe('');
		expect(normaliseHex('red')).toBe('');
	});
	it('picks readable ink for a swatch', () => {
		expect(inkOn('#FFFFFF')).toBe('#000000');
		expect(inkOn('#1F4E79')).toBe('#FFFFFF');
		expect(inkOn('nope')).toBe('#000000');
	});
	it('refuses a bad hex and stores a good one tidy', () => {
		const bad = validateBrandItems('colours', [{ id: 'c1', name: 'Blue', hex: 'blue' }], files);
		expect(bad.ok).toBe(false);
		const good = validateBrandItems('colours', [{ id: 'c1', name: 'Blue', hex: '1f4e79' }], files);
		expect(good.ok && good.items[0].hex).toBe('#1F4E79');
	});
});

describe('files and links', () => {
	it('a logo needs an uploaded file, and an invented id is refused', () => {
		const item = (file: string) => [{ id: 'l1', name: 'Mark', variant: 'mark', file }];
		expect(validateBrandItems('logos', item(FILE), files).ok).toBe(true);
		expect(validateBrandItems('logos', item('b'.repeat(32)), files).ok).toBe(false);
		expect(validateBrandItems('logos', item(''), files).ok).toBe(false);
	});
	it('a template needs a file or a link', () => {
		const t = (o: Record<string, string>) => [{ id: 't1', name: 'Poster', ...o }];
		expect(validateBrandItems('templates', t({}), files).ok).toBe(false);
		expect(validateBrandItems('templates', t({ link: 'https://example.com/t' }), files).ok).toBe(
			true
		);
		expect(validateBrandItems('templates', t({ file: FILE }), files).ok).toBe(true);
		expect(validateBrandItems('templates', t({ link: 'javascript:alert(1)' }), files).ok).toBe(
			false
		);
	});
	it('a font link must be a safe link', () => {
		const f = (url: string) => [{ id: 'f1', name: 'Inter', url }];
		expect(validateBrandItems('fonts', f('https://fonts.example/inter'), files).ok).toBe(true);
		expect(validateBrandItems('fonts', f('javascript:x'), files).ok).toBe(false);
	});
	it('the file picker lists what was uploaded', () => {
		const logos = BRAND_LISTS.find((l) => l.key === 'logos')!;
		const fl = fieldsWithFiles(logos, files).find((x) => x.key === 'file')!;
		expect(fl.options?.map((o) => o.value)).toEqual([FILE]);
		const eg = BRAND_LISTS.find((l) => l.key === 'examples')!;
		expect(fieldsWithFiles(eg, files).find((x) => x.key === 'file')!.options?.[0].value).toBe('');
	});
	it('files are served from /brand-file only', () => {
		expect(brandFileHref(FILE)).toBe(`/brand-file/${FILE}`);
		expect(brandFileHref(FILE, true)).toBe(`/brand-file/${FILE}?download`);
	});
});

describe('reading a kit', () => {
	it('an unknown or invalid list reads its default; archived items are left out', () => {
		const kit = readBrandKit({
			colours: {
				items: [
					{ id: 'x', name: 'Only', hex: '#000000' },
					{ id: 'y', name: 'Old', hex: '#111111', archived: true }
				]
			},
			voice: { items: 'nonsense' }
		});
		expect(kit.colours.map((c) => c.name)).toEqual(['Only']);
		expect(kit.voice).toEqual(DEFAULT_BRAND_KIT.voice);
		expect(readBrandItems('colours', null)).toBeNull();
	});
	it('gives every item a permanent id and drops unknown keys', () => {
		const items = cleanItems('voice', [{ title: 'Warm', text: 'x', evil: 'y' }]);
		expect(items[0].id).toBeTruthy();
		expect('evil' in items[0]).toBe(false);
	});
});
