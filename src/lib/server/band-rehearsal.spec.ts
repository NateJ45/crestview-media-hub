// Band rehearsals: setting one, its run order, answers, and where it shows (My Sundays words, the
// calendar feed). Placeholder names only.
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { cleanRehearsal, rehearsalWords, timeWords } from '#lib/band-rehearsal.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveHubSettings } from './hub-settings';
import { seedRota } from './rota-seed.testutil';
import { ensureBandServices, listBandServices, setBandMember, setBandSlot } from './band-rota';
import { saveSetlistRow, setLearned, learnedFor, removeSetlistRow } from './band-setlist';
import { bandCalendarEvents, mySundays } from './band-member';
import { practiceDays } from './band-practice';
import {
	addRunItem,
	answerRehearsal,
	moveRunItem,
	rehearsalResponses,
	rehearsalsFor,
	removeRunItem,
	saveRehearsal
} from './band-rehearsal';

const snap = () => {
	const s = structuredClone(fixture) as Snapshot;
	for (const rota of ['Bailey', 'Quinn'])
		s.people.push({
			rota,
			full: `${rota} Example`,
			status: 'Not on rota',
			email: `${rota.toLowerCase()}.band@example.com`,
			services: '',
			maxPerMonth: '',
			best: '',
			prefs: { never: '', notWith: '', notRunning: '', with: '', fav: '' },
			until: null,
			colour: ''
		});
	return s;
};

async function ready() {
	const db = memoryD1();
	await seedRota(db, snap());
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
	for (const rota of ['Bailey', 'Quinn'])
		await setBandMember(db, { rota, on: true, expected: false, by: 'Pat' });
	await ensureBandServices(db, '2026-11-20', '2026-12-31', 'Pat');
	const svc = (await listBandServices(db, '2026-11-20', '2026-12-31')).find(
		(s) => s.kind === 'cont' && s.needed
	)!;
	const seat = svc.seats[0];
	await setBandSlot(db, {
		serviceKey: svc.key,
		positionId: seat.positionId,
		seat: seat.seat,
		person: 'Bailey',
		expected: '',
		by: 'Pat'
	});
	return { db, key: svc.key, date: svc.date };
}

const input = { date: '2026-12-12', time: '19:00', place: 'The sanctuary', note: 'Bring a pen' };
const song = (db: D1Database, serviceKey: string, title: string) =>
	saveSetlistRow(db, {
		serviceKey,
		title,
		songKey: 'G',
		bpm: '72',
		chartUrl: '',
		recordingUrl: '',
		by: 'Pat'
	});

describe('cleaning and words', () => {
	it('checks the day, the time and the lengths; a blank day means no rehearsal', () => {
		expect(cleanRehearsal({ ...input, date: '' })).toEqual({ ok: true, value: null });
		expect(cleanRehearsal({ ...input, date: 'next week' })).toEqual({ ok: false, field: 'date' });
		expect(cleanRehearsal({ ...input, time: '25:00' })).toEqual({ ok: false, field: 'time' });
		expect(cleanRehearsal({ ...input, place: 'x'.repeat(121) })).toEqual({
			ok: false,
			field: 'place'
		});
		expect(cleanRehearsal({ ...input, time: '7:05' })).toMatchObject({
			ok: true,
			value: { time: '07:05' }
		});
	});
	it('says it in one line without the note', () => {
		expect(timeWords('19:00')).toBe('7:00 pm');
		expect(timeWords('00:30')).toBe('12:30 am');
		const c = cleanRehearsal(input);
		expect(c.ok && c.value && rehearsalWords(c.value)).toBe('Sat, Dec 12, 7:00 pm, The sanctuary');
	});
});

describe('the rehearsal and its run order', () => {
	it('sets, changes and takes away a rehearsal', async () => {
		const { db, key } = await ready();
		expect((await rehearsalsFor(db, [key])).size).toBe(0);
		expect(await saveRehearsal(db, { serviceKey: key, input, by: 'Pat' })).toEqual({
			ok: true,
			cleared: false
		});
		expect((await rehearsalsFor(db, [key])).get(key)?.rehearsal.place).toBe('The sanctuary');
		const bad = await saveRehearsal(db, {
			serviceKey: key,
			input: { ...input, time: 'x' },
			by: 'Pat'
		});
		expect(bad).toMatchObject({ ok: false, reason: 'invalid', field: 'time' });
		expect(
			await saveRehearsal(db, { serviceKey: key, input: { ...input, date: '' }, by: 'Pat' })
		).toEqual({
			ok: true,
			cleared: true
		});
		expect((await rehearsalsFor(db, [key])).size).toBe(0);
		expect(await saveRehearsal(db, { serviceKey: 'nope:cont', input, by: 'Pat' })).toMatchObject({
			ok: false,
			reason: 'no-service'
		});
	});

	it('orders songs and free items, never twice, and follows the setlist', async () => {
		const { db, key } = await ready();
		await song(db, key, 'First Song');
		await song(db, key, 'Second Song');
		expect(
			await addRunItem(db, { serviceKey: key, kind: 'free', title: 'Sound check', by: 'Pat' })
		).toEqual({ ok: false, reason: 'no-rehearsal' });
		await saveRehearsal(db, { serviceKey: key, input, by: 'Pat' });
		await addRunItem(db, { serviceKey: key, kind: 'free', title: 'Sound check', by: 'Pat' });
		expect(await addRunItem(db, { serviceKey: key, kind: 'song', by: 'Pat' })).toEqual({
			ok: true,
			added: 2
		});
		// Adding all again adds nothing.
		expect(await addRunItem(db, { serviceKey: key, kind: 'song', by: 'Pat' })).toEqual({
			ok: true,
			added: 0
		});
		let items = (await rehearsalsFor(db, [key])).get(key)!.items;
		expect(items.map((i) => i.title)).toEqual(['Sound check', 'First Song', 'Second Song']);
		await moveRunItem(db, { serviceKey: key, id: items[2].id, dir: 'up', by: 'Pat' });
		items = (await rehearsalsFor(db, [key])).get(key)!.items;
		expect(items.map((i) => i.title)).toEqual(['Sound check', 'Second Song', 'First Song']);
		await removeRunItem(db, { serviceKey: key, id: items[0].id, by: 'Pat' });
		// A song taken off the setlist leaves the order with it.
		await removeSetlistRow(db, { serviceKey: key, id: items[1].setlistId!, by: 'Pat' });
		items = (await rehearsalsFor(db, [key])).get(key)!.items;
		expect(items.map((i) => i.title)).toEqual(['First Song']);
		expect(
			await addRunItem(db, { serviceKey: key, kind: 'free', title: '   ', by: 'Pat' })
		).toEqual({ ok: false, reason: 'invalid' });
	});
});

describe('answers', () => {
	it('only a seated person answers, only for themselves, and leaders see first names', async () => {
		const { db, key } = await ready();
		await saveRehearsal(db, { serviceKey: key, input, by: 'Pat' });
		expect(await answerRehearsal(db, { rota: 'Quinn', serviceKey: key, answer: 'yes' })).toBe(
			false
		);
		expect(await answerRehearsal(db, { rota: 'Bailey', serviceKey: key, answer: 'yes' })).toBe(
			true
		);
		const mine = (await rehearsalResponses(db, [key], 'Bailey', false)).get(key)!;
		expect(mine).toEqual({ mine: 'yes', yes: [], no: [], notYet: [] });
		const lead = (await rehearsalResponses(db, [key], 'Pat', true)).get(key)!;
		expect(lead.yes).toEqual(['Bailey']);
		await answerRehearsal(db, { rota: 'Bailey', serviceKey: key, answer: 'no' });
		expect((await rehearsalResponses(db, [key], 'Pat', true)).get(key)!.no).toEqual(['Bailey']);
		await answerRehearsal(db, { rota: 'Bailey', serviceKey: key, answer: null });
		const after = (await rehearsalResponses(db, [key], 'Bailey', false)).get(key)!;
		expect(after.mine).toBe('');
	});
	it('needs a rehearsal to answer', async () => {
		const { db, key } = await ready();
		expect(await answerRehearsal(db, { rota: 'Bailey', serviceKey: key, answer: 'yes' })).toBe(
			false
		);
	});
});

describe('where it shows', () => {
	it('My Sundays and the practice page carry it, and the calendar adds one event', async () => {
		const { db, key, date } = await ready();
		await saveRehearsal(db, { serviceKey: key, input, by: 'Pat' });
		await answerRehearsal(db, { rota: 'Bailey', serviceKey: key, answer: 'yes' });
		const mine = await mySundays(db, 'Bailey', '2026-11-20', '2026-12-31');
		const seat = mine.find((m) => m.serviceKey === key)!;
		expect(seat.rehearsalAt).toBe('Sat, Dec 12, 7:00 pm, The sanctuary');
		expect(seat.rehearsal?.answer).toBe('yes');
		const days = await practiceDays(db, { from: '2026-11-20', to: date, viewer: 'Bailey', max: 8 });
		expect(days.find((d) => d.key === key)?.rehearsal?.when.place).toBe('The sanctuary');
		const ics = (
			await bandCalendarEvents(db, 'Bailey', '2026-11-20', '2026-12-31', '20261210T000000Z')
		).join('\n');
		expect(ics).toContain(`UID:band-rehearsal-${key}@crestview-media-hub`);
		expect(ics).toContain('DTSTART;TZID=America/New_York:20261212T190000');
		expect(ics).not.toContain('Bring a pen');
		// Someone with no seat gets no rehearsal event.
		const other = (await bandCalendarEvents(db, 'Quinn', '2026-11-20', '2026-12-31', 'x')).join(
			'\n'
		);
		expect(other).not.toContain('band-rehearsal');
	});
	it('the learned ticks stay first names for leaders', async () => {
		const { db, key } = await ready();
		await song(db, key, 'First Song');
		await setLearned(db, { rota: 'Bailey', serviceKey: key, on: true });
		expect((await learnedFor(db, [key], 'Pat')).get(key)?.names).toEqual(['Bailey']);
	});
});
