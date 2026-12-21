// A seat's answers belong to the person in it: when a leader moves them out, a "can't" or a yes
// they gave stops counting, and a later return starts clean. Placeholder names only.
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveHubSettings } from './hub-settings';
import { seedRota } from './rota-seed.testutil';
import {
	bandSeatStates,
	ensureBandServices,
	listBandServices,
	setBandMember,
	setBandSkill,
	setBandSlot
} from './band-rota';
import { answerRehearsal, rehearsalResponses, saveRehearsal } from './band-rehearsal';
import { learnedFor, setLearned } from './band-setlist';
import { leaderInbox, mySundays, setBandConfirm, setBandDecline } from './band-member';

const FROM = '2026-11-20';
const TO = '2026-12-31';

async function ready() {
	const db = memoryD1();
	const s = structuredClone(fixture) as Snapshot;
	for (const rota of ['Bailey', 'Rowan'])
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
	await seedRota(db, s);
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
	for (const rota of ['Bailey', 'Rowan']) {
		await setBandMember(db, { rota, on: true, expected: false, by: 'Pat' });
		await setBandSkill(db, { rota, positionId: 'keys', level: 'plays', expected: null, by: 'Pat' });
	}
	await ensureBandServices(db, FROM, TO, 'Pat');
	const [a] = (await listBandServices(db, FROM, TO)).filter((s) => s.kind === 'cont' && s.needed);
	const seat = a.seats.find((x) => x.positionId === 'keys')!;
	const put = (person: string, expected: string, undo = false) =>
		setBandSlot(db, {
			serviceKey: a.key,
			positionId: 'keys',
			seat: seat.seat,
			person,
			expected,
			by: 'Pat',
			undo
		});
	await put('Bailey', '');
	return { db, a, seat, put };
}

describe('answers follow the person in the seat', () => {
	it('a seat declined, handed on and handed back is not still declined', async () => {
		const { db, a, seat, put } = await ready();
		await setBandDecline(db, { rota: 'Bailey', serviceKey: a.key, on: true });
		await put('Rowan', 'Bailey');
		expect((await leaderInbox(db, FROM)).declines).toEqual([]);
		await put('Bailey', 'Rowan');
		const key = `${a.key}|keys|${seat.seat}`;
		const view = (await listBandServices(db, FROM, TO)).filter((s) => s.key === a.key);
		expect((await bandSeatStates(db, view))[key]).toBe('not-yet');
		expect((await leaderInbox(db, FROM)).declines).toEqual([]);
		expect((await mySundays(db, 'Bailey', FROM, TO))[0].declined).toBe(false);
	});

	it('a yes given before the person was taken off the service is asked again', async () => {
		const { db, a, put } = await ready();
		await setBandConfirm(db, { rota: 'Bailey', serviceKey: a.key, on: true });
		await put('', 'Bailey');
		await put('Bailey', '');
		expect((await mySundays(db, 'Bailey', FROM, TO))[0].confirmed).toBe(false);
	});

	it('a rehearsal answer from someone no longer on the service is not counted', async () => {
		const { db, a, put } = await ready();
		await saveRehearsal(db, {
			serviceKey: a.key,
			input: { date: '2026-11-25', time: '19:00', place: 'Room', note: '' },
			by: 'Pat'
		});
		await answerRehearsal(db, { rota: 'Bailey', serviceKey: a.key, answer: 'yes' });
		await put('Rowan', 'Bailey');
		const seen = (await rehearsalResponses(db, [a.key], 'Pat', true)).get(a.key)!;
		expect(seen.yes).toEqual([]);
		expect(seen.notYet).toEqual(['Rowan']);
		await put('Bailey', 'Rowan');
		expect((await rehearsalResponses(db, [a.key], 'Bailey', true)).get(a.key)!.mine).toBe('');
	});

	it('"I have learned the set" goes when the person is taken off the service', async () => {
		const { db, a, put } = await ready();
		await setLearned(db, { rota: 'Bailey', serviceKey: a.key, on: true });
		expect((await learnedFor(db, [a.key], 'Pat')).get(a.key)?.names).toEqual(['Bailey']);
		await put('Rowan', 'Bailey');
		expect((await learnedFor(db, [a.key], 'Pat')).get(a.key)?.names ?? []).toEqual([]);
	});
});
