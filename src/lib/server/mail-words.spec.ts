// A special service in an email: its own name and time, on its own day. Placeholders only.
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Service, Snapshot } from '../rota-types';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { sundayCard } from './email-kit';
import { mailJobs, seeDay } from './mail-words';
import { jobWordsOn, serviceOn, specialWords } from '#lib/service-words.js';
import { aboutOf, orderBlocks } from './order-mail';
import type { MyJob } from './team-sundays';

const EVE = { date: '2027-12-24', special: true, note: 'Christmas Eve, one service at 5:00 pm' };
const JOB: MyJob = {
	slot: 'tradSound',
	role: 'Sound',
	service: 'Traditional',
	tone: 'sound',
	time: null,
	arrive: null,
	room: 'Main Sanctuary'
};

describe('mail words', () => {
	it('reads a special’s name and time from its note', () => {
		expect(specialWords(EVE.note)).toEqual({ name: 'Christmas Eve', time: '5:00 pm' });
		expect(specialWords('Prayer night, 7pm')).toEqual({ name: 'Prayer night', time: '7:00 pm' });
		expect(specialWords('')).toEqual({ name: 'Special service', time: '' });
	});
	it('names the service a job is in, and the day', () => {
		const sunday = { date: '2027-03-07', special: false, note: '' };
		expect(serviceOn('Traditional', EVE)).toBe('Christmas Eve 5:00 pm');
		expect(serviceOn('Traditional', sunday)).toBe('Traditional');
		expect(serviceOn('Both services', sunday)).toBe('both services');
		expect(seeDay('2027-12-24')).toBe('See that Friday');
		expect(seeDay('2027-03-07')).toBe('See that Sunday');
	});
	it('says the same in a notice on the phone', () => {
		expect(jobWordsOn('tradSound', EVE)).toBe('Sound, Christmas Eve 5:00 pm');
		expect(jobWordsOn('tradSound', { ...EVE, special: false })).toBe('Sound, Traditional');
	});
	it('draws the job card with both', () => {
		const card = sundayCard(EVE.date, mailJobs(EVE, [JOB]));
		expect(card.text).toContain('Sound, Christmas Eve, 5:00 pm');
		expect(card.html).not.toContain('Traditional');
		expect(mailJobs({ ...EVE, special: false }, [JOB])).toEqual([JOB]);
	});
	it('gives a special’s order of service its name and real start times', async () => {
		const db = memoryD1();
		const snap = structuredClone(fixture) as unknown as Snapshot;
		snap.services = [{ ...snap.services[0], id: EVE.date, ...EVE } as Service];
		await upsertSnapshot(db, snap);
		const about = (await aboutOf(db, EVE.date, 'special'))!;
		expect(about).toEqual({ title: 'Christmas Eve', date: EVE.date, time: '5:00 pm' });
		const item = {
			section: 'Gathering',
			kind: 'word' as const,
			who: '',
			notes: {},
			cues: {},
			songId: null,
			songKey: '',
			setlistId: null
		};
		const text = orderBlocks({
			about,
			items: [
				{ ...item, id: 'i1', title: 'Welcome', length: 120 },
				{ ...item, id: 'i2', title: 'Reading', length: 180 }
			],
			note: '',
			senderFirst: 'Pat',
			printHref: null
		})
			.map((b) => b.text)
			.join('\n');
		expect(text).toContain('5:02 pm');
		expect(text).not.toContain('+');
	});
});

describe('notice words on a special service', () => {
	const sunday = { date: '2027-03-07', special: false, note: '' };
	it('gives a held job, a part and a swap the special’s own name', async () => {
		const { heldWordsOn, placeOn } = await import('../service-words');
		const { partWords } = await import('#lib/part-words.js');
		const { swapSentence, jobName } = await import('./swaps');
		const jobs = [{ role: 'Sound', service: 'Traditional' }];
		expect(heldWordsOn(jobs, EVE)).toBe('Sound, Christmas Eve 5:00 pm');
		expect(heldWordsOn(jobs, sunday)).toBe('Sound, Traditional');
		expect(placeOn(EVE)).toBe('Christmas Eve 5:00 pm');
		expect(placeOn(sunday)).toBeUndefined();
		expect(partWords('tradSound', EVE.date, 'Christmas Eve')).toBe('Sound, Christmas Eve');
		expect(partWords('tradSound', sunday.date)).toBe('Sound, Traditional');
		expect(jobName('contSound', 'Christmas Eve')).toBe('Christmas Eve Sound');
		expect(jobName('contSound')).toBe('Contemporary Sound');
		const s = {
			person: 'Sam',
			taker: 'Pat',
			asked: '',
			serviceId: EVE.date,
			slot: 'contSound' as const,
			wantServiceId: sunday.date,
			wantSlot: 'contSound' as const
		};
		expect(swapSentence(s, { have: 'Christmas Eve' })).toBe(
			'Sam and Pat agreed to swap Christmas Eve Sound, Dec 24 for Contemporary Sound, Mar 7'
		);
	});
});
