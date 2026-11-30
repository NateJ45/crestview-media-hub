// The Academy card's picture from R2: only current.json and set.json, null on anything odd.
import { describe, expect, it } from 'vitest';
import { loadDeskPicture } from './desk-entry';

const enc = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
function bucket(files: Record<string, Uint8Array>, reads: string[] = []) {
	return {
		async get(key: string) {
			reads.push(key);
			const b = files[key];
			return b ? { json: async () => JSON.parse(new TextDecoder().decode(b)) } : null;
		}
	} as unknown as R2Bucket;
}

describe('loadDeskPicture', () => {
	it('reads the set in use and never the control map', async () => {
		const reads: string[] = [];
		const pic = await loadDeskPicture(
			bucket(
				{
					'desk/current.json': enc({ version: 'v5' }),
					'desk/v5/set.json': enc({ views: ['top-down'], variants: { light: ['top-down'] } })
				},
				reads
			)
		);
		expect(pic?.dark).toBe('/my/learn/desk/img/v5/top-down.webp');
		expect(pic?.light).toBe('/my/learn/desk/img/v5/top-down-light.webp');
		expect(reads).toEqual(['desk/current.json', 'desk/v5/set.json']);
	});

	it('gives null with no bucket, no set, a bad version or a broken file', async () => {
		expect(await loadDeskPicture(undefined)).toBeNull();
		expect(await loadDeskPicture(bucket({}))).toBeNull();
		expect(
			await loadDeskPicture(bucket({ 'desk/current.json': enc({ version: '../x' }) }))
		).toBeNull();
		expect(
			await loadDeskPicture(
				bucket({
					'desk/current.json': enc({ version: 'v5' }),
					'desk/v5/set.json': new TextEncoder().encode('{not json')
				})
			)
		).toBeNull();
	});
});
