import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Service } from './rota-types.js';
import { heldWordsOn, jobWordsOn, placeOn, serviceOn, specialWords } from './service-words.js';
import { specialRoom } from './slots.js';
import { SEAT_WORDS } from './service-words.seats.testutil.js';

const eve = { date: '2026-12-24', special: true, note: 'Christmas Eve, 5:00 pm' };
const sunday = { date: '2026-12-20', special: false, note: '' };

describe('what a service is called on its date', () => {
	it('gives a special its own name and start, whatever seats it uses', () => {
		expect(specialWords(eve.note)).toEqual({ name: 'Christmas Eve', time: '5:00 pm' });
		expect(placeOn(eve)).toBe('Christmas Eve 5:00 pm');
		for (const seat of ['Traditional', 'Contemporary', 'Both services'])
			expect(serviceOn(seat, eve)).toBe('Christmas Eve 5:00 pm');
		expect(jobWordsOn('tradSound', eve)).toBe('Sound, Christmas Eve 5:00 pm');
		expect(
			heldWordsOn(
				[
					{ role: 'Sound', service: 'Traditional' },
					{ role: 'Stream', service: 'Contemporary' }
				],
				eve
			)
		).toBe('Sound, Christmas Eve 5:00 pm and Stream, Christmas Eve 5:00 pm');
	});

	it('says a special with no time, or no name, plainly', () => {
		expect(placeOn({ ...eve, note: 'Good Friday' })).toBe('Good Friday');
		expect(placeOn({ ...eve, note: '' })).toBe('Special service');
	});

	it('leaves an ordinary Sunday to the seat, even with a note', () => {
		expect(placeOn({ ...sunday, note: 'Communion' })).toBeUndefined();
		expect(serviceOn('Traditional', sunday)).toBe('Traditional');
		expect(jobWordsOn('contSound', sunday)).toBe('Sound, Contemporary');
	});

	it('gives a special one room: that of the seats it uses', () => {
		const row = (slots: object) => ({ ...eve, slots }) as unknown as Service;
		expect(specialRoom(row({ tradSound: 'Sam', contSound: '—' }))).toBe('Main Sanctuary');
		expect(specialRoom(row({ tradSound: '—', contSound: 'Sam' }))).toBe('Middle Sanctuary');
	});
});

/**
 * The guard. A line that turns a seat into words, and says nothing about specials, is counted per
 * file; a file may have as many as `SEAT_WORDS` says (read and found to be about no special date:
 * a checklist, gear, a regular Sunday, or words already taken from the row) and a new file none.
 */
const CALL =
	/\bserviceName\([^()]*(?:\bservice\b|, *[^()]*\bdate\b)[^()]*\)|\b(?:jobWords|partWords)\([^,()]*\)/;
const KNOWS = /placeOn\(|serviceOn\(|\bplace\b|special|seat-ok:/i;

function files(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
		e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]
	);
}
function seatLines(source: string): string[] {
	const all = source.split(/\r?\n/);
	return (
		all
			// The formatter breaks a long expression, so the lines beside it count as part of it.
			.filter(
				(l, i) => CALL.test(l) && !KNOWS.test(all.slice(Math.max(0, i - 2), i + 2).join('\n'))
			)
			.filter((l) => !/^\s*(\/\/|\*|\/\*|export function |function )/.test(l))
			.map((l) => l.trim())
	);
}

describe('new code names a dated job through service-words.ts', () => {
	it('sees the mistake, and not the rule', () => {
		expect(seatLines('const t = serviceName(job.service, row.date);')).toHaveLength(1);
		expect(seatLines('const t = serviceName(job.service);')).toHaveLength(1);
		expect(seatLines('const t = jobWords(slot);')).toHaveLength(1);
		expect(seatLines('const t = serviceOn(job.service, row);')).toEqual([]);
		expect(seatLines('const t = jobWords(slot, placeOn(row));')).toEqual([]);
		expect(seatLines('const t = serviceName(id); // a menu of services')).toEqual([]);
	});

	it('finds no file with more of them than it had', () => {
		const over = files('src')
			.map((f) => f.replace(/\\/g, '/'))
			.filter((f) => /\.(ts|svelte)$/.test(f) && !/\.(spec|testutil)\.ts$/.test(f))
			.flatMap((f) => {
				const lines = seatLines(readFileSync(f, 'utf8'));
				return lines.length > (SEAT_WORDS[f] ?? 0) ? [`${f}\n    ${lines.join('\n    ')}`] : [];
			});
		expect(
			over,
			'A special service sits on the Traditional or Contemporary seats, so these words would say ' +
				'"Traditional" on Christmas Eve. Use serviceOn, jobWordsOn, heldWordsOn or placeOn from ' +
				'src/lib/service-words.ts with the row. When the line is about no date (a checklist, gear) ' +
				'or its words already come from the row, end it with "// seat-ok: why".'
		).toEqual([]);
	});
});
