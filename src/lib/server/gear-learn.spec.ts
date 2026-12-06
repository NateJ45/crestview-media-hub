// Learn the kit over the real migrations (node:sqlite): links, model and panel are stored and
// read back, and a bad list never reaches the table. Placeholder content only.
import { describe, expect, it } from 'vitest';
import type { GearInput } from '#lib/gear.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { createGear, getGear, listGear, updateGear } from './gear';

const base: GearInput = {
	name: 'Desk',
	kind: 'desk',
	job: 'sound',
	room: 'Main Sanctuary',
	purpose: 'Placeholder purpose.',
	guides: [],
	state: 'working',
	notes: ''
};

describe('gear links, model and panel', () => {
	it('stores them, reads them back and edits them', async () => {
		const db = memoryD1();
		const made = await createGear(db, 'Sam', {
			...base,
			model: 'Placeholder Desk 32',
			panel: 'atem-sdi-pro-iso',
			links: [{ label: 'Manual', kind: 'manual', url: 'https://example.com/m?utm_source=x' }]
		});
		expect(made.ok).toBe(true);
		if (!made.ok || !('id' in made)) return;
		const item = await getGear(db, made.id);
		expect(item?.model).toBe('Placeholder Desk 32');
		expect(item?.panel).toBe('atem-sdi-pro-iso');
		expect(item?.links).toEqual([
			{ label: 'Manual', kind: 'manual', url: 'https://example.com/m' }
		]);

		const edited = await updateGear(db, 'Sam', made.id, { ...base, links: [], model: '' });
		expect(edited.ok).toBe(true);
		const after = (await listGear(db)).find((g) => g.id === made.id);
		expect(after?.links).toEqual([]);
		expect(after?.model).toBe('');
		expect(after?.panel).toBe('');
	});

	it('refuses a bad list or a serial-looking model and writes nothing', async () => {
		const db = memoryD1();
		const bad = await createGear(db, 'Sam', {
			...base,
			model: 'Desk 123456789',
			links: [{ label: 'Manual', kind: 'manual', url: 'http://example.com' }]
		});
		expect(bad.ok).toBe(false);
		expect(await listGear(db)).toHaveLength(0);
	});

	it('old rows read as an empty list, empty model and no panel', async () => {
		const db = memoryD1();
		const made = await createGear(db, 'Sam', base);
		if (!made.ok || !('id' in made)) throw new Error('no id');
		const item = await getGear(db, made.id);
		expect(item).toMatchObject({ links: [], model: '', panel: '' });
	});
});
