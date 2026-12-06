// "Learn this kit": links, model words and "Walk the signal". Placeholder names only.
import { describe, expect, it } from 'vitest';
import { cleanGearInput, cleanGearLinks, looksLikeSerial, manualFirst } from './gear';
import { walkFrom, type MapLine } from './gear-map';

const link = (url: string, over: Record<string, unknown> = {}) => ({
	label: 'Manual',
	kind: 'manual',
	url,
	...over
});

describe('cleanGearLinks', () => {
	it('keeps good https links and drops tracking parameters', () => {
		const r = cleanGearLinks([
			link('https://example.com/manual.pdf?utm_source=x&page=2&fbclid=1&gclid=2&UTM_medium=m')
		]);
		expect(r).toEqual({
			ok: true,
			value: [{ label: 'Manual', kind: 'manual', url: 'https://example.com/manual.pdf?page=2' }]
		});
	});

	it('refuses http, other schemes, sign-in details, no host and long addresses', () => {
		for (const url of [
			'http://example.com/a',
			'javascript:alert(1)',
			'https://user:pw@example.com/a',
			'https://',
			'example.com/a',
			`https://example.com/${'a'.repeat(500)}`
		])
			expect(cleanGearLinks([link(url)]).ok, url).toBe(false);
	});

	it('refuses a missing name, a long name and an unknown kind', () => {
		expect(cleanGearLinks([link('https://example.com/a', { label: '' })]).ok).toBe(false);
		expect(cleanGearLinks([link('https://example.com/a', { label: 'x'.repeat(41) })]).ok).toBe(
			false
		);
		expect(cleanGearLinks([link('https://example.com/a', { kind: 'shop' })]).ok).toBe(false);
	});

	it('drops repeats, ignores empty rows and allows at most eight', () => {
		const r = cleanGearLinks([
			link('https://example.com/a'),
			link('https://example.com/a?utm_x=1'),
			{ label: '', kind: 'other', url: '' }
		]);
		expect(r.ok && r.value).toHaveLength(1);
		const nine = Array.from({ length: 9 }, (_, i) => link(`https://example.com/${i}`));
		expect(cleanGearLinks(nine).ok).toBe(false);
		expect(cleanGearLinks(nine.slice(0, 8)).ok).toBe(true);
	});

	it('treats nothing as an empty list and a non-list as a problem', () => {
		expect(cleanGearLinks(undefined)).toEqual({ ok: true, value: [] });
		expect(cleanGearLinks('bad').ok).toBe(false);
	});

	it('lists manuals first', () => {
		const r = cleanGearLinks([
			link('https://example.com/s', { label: 'Help', kind: 'support' }),
			link('https://example.com/m')
		]);
		expect(r.ok && manualFirst(r.value).map((l) => l.kind)).toEqual(['manual', 'support']);
	});
});

describe('model and panel', () => {
	const base = {
		name: 'Desk',
		kind: 'desk',
		job: '',
		room: '',
		purpose: '',
		guides: [] as string[]
	};
	const input = (over: Record<string, unknown>) =>
		cleanGearInput({ ...base, state: 'working', notes: '', ...over });

	it('accepts make and model words', () => {
		const r = input({ model: '  Placeholder   Desk 32 ' });
		expect(r.ok && r.value.model).toBe('Placeholder Desk 32');
	});

	it('refuses anything that looks like a serial number', () => {
		expect(looksLikeSerial('SN 1234 5678')).toBe(true);
		expect(looksLikeSerial('Desk 32')).toBe(false);
		const r = input({ model: 'Desk 123456789' });
		expect(!r.ok && r.problems.model).toMatch(/serial/);
		expect(input({ model: 'x'.repeat(61) }).ok).toBe(false);
	});

	it('takes a panel slug or nothing', () => {
		expect(input({ panel: 'atem-sdi-pro-iso' }).ok).toBe(true);
		expect(input({ panel: '' }).ok).toBe(true);
		expect(input({ panel: 'Bad Panel!' }).ok).toBe(false);
	});

	it('reports a bad links list on the links field', () => {
		const r = input({ links: [link('http://example.com')] });
		expect(!r.ok && r.problems.links).toBeTruthy();
	});
});

describe('walkFrom', () => {
	const b = (id: string, status: 'installed' | 'planned' = 'installed') => ({ id, status });
	const ln = (id: string, from: string, to: string, over: Partial<MapLine> = {}): MapLine => ({
		id,
		from,
		to,
		kind: 'audio',
		label: '',
		status: 'installed',
		fromPort: '',
		toPort: '',
		tag: '',
		...over
	});

	it('walks a chain in order', () => {
		const map = {
			boxes: [b('desk'), b('stage'), b('amp')],
			lines: [ln('l2', 'stage', 'amp'), ln('l1', 'desk', 'stage')]
		};
		expect(walkFrom(map, 'desk').map((h) => [h.from, h.to])).toEqual([
			['desk', 'stage'],
			['stage', 'amp']
		]);
	});

	it('goes breadth-first and says where it splits', () => {
		const map = {
			boxes: [b('a'), b('b'), b('c'), b('d')],
			lines: [ln('l1', 'a', 'b'), ln('l2', 'a', 'c'), ln('l3', 'b', 'd')]
		};
		const hops = walkFrom(map, 'a');
		expect(hops.map((h) => h.to)).toEqual(['b', 'c', 'd']);
		expect(hops.map((h) => h.splits)).toEqual([true, true, false]);
		expect(hops[0].branches).toBe(2);
	});

	it('is safe on a loop', () => {
		const map = {
			boxes: [b('a'), b('b')],
			lines: [ln('l1', 'a', 'b'), ln('l2', 'b', 'a')]
		};
		expect(walkFrom(map, 'a')).toHaveLength(2);
	});

	it('leaves out planned parts and answers nothing for an unknown or planned start', () => {
		const map = {
			boxes: [b('a'), b('b', 'planned'), b('c')],
			lines: [ln('l1', 'a', 'b'), ln('l2', 'a', 'c'), ln('l3', 'a', 'c', { status: 'planned' })]
		};
		expect(walkFrom(map, 'a').map((h) => h.lineId)).toEqual(['l2']);
		expect(walkFrom(map, 'b')).toEqual([]);
		expect(walkFrom(map, 'zz')).toEqual([]);
	});
});
