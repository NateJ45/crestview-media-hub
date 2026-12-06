// Port cleaning and the quick fillers. Placeholder names only.
import { describe, expect, it } from 'vitest';
import { cleanPorts, copyPorts, numberedPorts, portSummary } from './gear-ports';

let n = 0;
const id = () => `port${String(++n).padStart(3, '0')}`;

describe('numberedPorts', () => {
	it('makes "Ch 1" to "Ch 16" the same way in and kind', () => {
		const list = numberedPorts('Ch', 16, 'in', 'audio', id);
		expect(list).toHaveLength(16);
		expect(list[0]).toMatchObject({ name: 'Ch 1', dir: 'in', kind: 'audio' });
		expect(list[15].name).toBe('Ch 16');
		expect(new Set(list.map((p) => p.id)).size).toBe(16);
	});
	it('can start part way, work with no prefix and never pass the limit', () => {
		expect(numberedPorts('Out', 2, 'out', 'video', id, 5).map((p) => p.name)).toEqual([
			'Out 5',
			'Out 6'
		]);
		expect(numberedPorts('', 2, 'in', 'audio', id).map((p) => p.name)).toEqual(['1', '2']);
		expect(numberedPorts('Ch', 500, 'in', 'audio', id)).toHaveLength(64);
		expect(numberedPorts('Ch', -3, 'in', 'audio', id)).toEqual([]);
	});
	it('what it makes is valid', () => {
		expect(cleanPorts(numberedPorts('Ch', 16, 'in', 'audio', id)).ok).toBe(true);
	});
});

describe('copyPorts', () => {
	it('keeps names, ways and kinds and gives every copy a new id', () => {
		const from = numberedPorts('Ch', 3, 'in', 'audio', id);
		const copy = copyPorts(from, id);
		expect(copy.map((p) => p.name)).toEqual(from.map((p) => p.name));
		expect(copy.some((p) => from.some((q) => q.id === p.id))).toBe(false);
	});
});

describe('cleanPorts', () => {
	it('tidies names and refuses repeats, addresses and bad values', () => {
		const ok = cleanPorts([{ id: 'portaaa', name: '  Ch   1 ', dir: 'in', kind: 'audio' }]);
		expect(ok).toEqual({
			ok: true,
			value: [{ id: 'portaaa', name: 'Ch 1', dir: 'in', kind: 'audio' }]
		});
		const bad = (p: object) =>
			cleanPorts([{ id: 'portaaa', name: 'Ch 1', dir: 'in', kind: 'audio', ...p }]);
		expect(bad({ name: '10.0.0.7' }).ok).toBe(false);
		expect(bad({ name: '123456789012' }).ok).toBe(false);
		expect(bad({ name: 'x'.repeat(31) }).ok).toBe(false);
		expect(bad({ dir: 'up' }).ok).toBe(false);
		expect(bad({ id: 'no' }).ok).toBe(false);
		expect(cleanPorts('x').ok).toBe(false);
	});
	it('allows the same name once each way', () => {
		expect(
			cleanPorts([
				{ id: 'portaaa', name: 'Link', dir: 'in', kind: 'network' },
				{ id: 'portbbb', name: 'Link', dir: 'out', kind: 'network' }
			]).ok
		).toBe(true);
	});
});

describe('portSummary', () => {
	it('counts a both port on each side', () => {
		expect(portSummary([{ dir: 'in' }, { dir: 'in' }, { dir: 'out' }, { dir: 'both' }])).toBe(
			'3 in, 2 out'
		);
		expect(portSummary([])).toBe('');
	});
});
