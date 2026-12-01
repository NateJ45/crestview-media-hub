import { describe, expect, it } from 'vitest';
import { checkFile, makeQueue, queueBusy, queueStatus, stateWords } from './bulk-upload';

const f = (name: string, type: string, size = 1000) => ({ name, type, size });

describe('bulk upload queue words', () => {
	it('takes pictures and small MP4s, and says why not otherwise', () => {
		expect(checkFile(f('a.jpg', 'image/jpeg'))).toBe('');
		expect(checkFile(f('a.mp4', 'video/mp4', 20_000_000))).toBe('');
		expect(checkFile(f('a.mp4', 'video/mp4', 20_000_001))).toBe('Too big: 20 MB is the limit');
		expect(checkFile(f('a.mov', 'video/quicktime'))).toBe('Use an MP4 video (H.264)');
		expect(checkFile(f('a.pdf', 'application/pdf'))).toMatch(/JPEG, PNG or WebP/);
	});

	it('puts refused files in already failed and counts as it goes', () => {
		const q = makeQueue([
			f('a.jpg', 'image/jpeg'),
			f('b.mov', 'video/quicktime'),
			f('c.png', 'image/png')
		]);
		expect(q.map((i) => i.state)).toEqual(['waiting', 'failed', 'waiting']);
		expect(queueBusy(q)).toBe(true);
		expect(queueStatus(q)).toBe('Uploading 2 of 3');
		q[0].state = 'done';
		expect(queueStatus(q)).toBe('Uploading 3 of 3');
		q[2].state = 'failed';
		q[2].message = 'It did not save';
		expect(queueBusy(q)).toBe(false);
		expect(queueStatus(q)).toBe('Finished: 1 added, 2 did not go in');
		expect(stateWords(q[2])).toBe('It did not save');
	});

	it('reads Done when everything went in', () => {
		const q = makeQueue([f('a.jpg', 'image/jpeg')]);
		q[0].state = 'done';
		expect(queueStatus(q)).toBe('Done: 1 added');
	});
});
