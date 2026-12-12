// Bringing a new person in (flow audit package 6, docs/flow-audit/PLAN.md): the prefilled Roster
// add from an enquiry, the First Sunday link target, the worship "Bring them in", the one Creative
// team list and the guardian's switch for a child on no rota. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Person, Snapshot } from '#lib/rota-types.js';
import { creativeTeam } from '#lib/rota-teams.js';
import { firstSundayHref } from '#lib/first-sunday.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import {
	enquiryPrefill,
	enquiryTrainingJob,
	getEnquiry,
	saveEnquiry,
	setEnquiryStage,
	type EnquiryJob
} from './enquiries';
import { bringIn, placeOf, settleBringIn, worshipSignups } from './bring-in';
import { listChoir } from './choir';
import { fillCandidates } from './admin-fill';
import { waitingChildren } from './child-ready';

const NOW = new Date('2026-12-06T15:00:00Z');
const SALT = 'test-salt-not-real';
const LEAD = { rota: 'Wren', roles: ['worship:lead' as const], by: 'Wren' };

let db: ReturnType<typeof memoryD1>;

async function enquiry(jobs: EnquiryJob[], contact = 'riley.new@example.org', name = 'Riley New') {
	const saved = (await saveEnquiry(db, { name, contact, job: jobs[0], jobs }, `h-${contact}`, NOW))
		.saved!;
	return saved.id;
}

function person(p: Partial<Person> & { rota: string }): Person {
	return {
		full: `${p.rota} Example`,
		status: 'On rota',
		email: '',
		services: '',
		maxPerMonth: '',
		best: '',
		prefs: { never: '', notWith: '', notRunning: '', with: '', fav: '' },
		until: null,
		colour: '',
		...p
	} as Person;
}

beforeEach(async () => {
	db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
});

describe('"Add <name> to the Roster" from an enquiry', () => {
	it('fills the name, the email when the contact is one, and the jobs', async () => {
		const id = await enquiry(['photo', 'sound']);
		await setEnquiryStage(db, id, 'joined', 'Pat', NOW);
		const p = enquiryPrefill((await getEnquiry(db, id))!);
		expect(p).toMatchObject({
			id: String(id),
			name: 'Riley New',
			email: 'riley.new@example.org',
			creative: true,
			ready: true
		});
		expect(p.jobs).toMatch(/Sound/);
		expect(enquiryTrainingJob({ job: 'cam', jobs: ['cam', 'photo'] })).toBe('camera');
	});

	it('never puts a phone number in the email box', async () => {
		const id = await enquiry(['sound'], '0123 456 7890');
		const p = enquiryPrefill((await getEnquiry(db, id))!);
		expect(p.email).toBe('');
		expect(p.creative).toBe(false);
		expect(p.ready).toBe(false);
	});
});

describe('the First Sunday link', () => {
	it('opens the Care tab, where the block is, at the block', () => {
		expect(firstSundayHref('Sam L')).toBe('/admin/people/Sam%20L?tab=care#first-sunday');
	});
});

describe('"Bring them in" on a worship sign-up', () => {
	it('lists new worship sign-ups without names or contacts', async () => {
		await enquiry(['choir']);
		await enquiry(['sound'], 'other@example.org', 'Other Person');
		const list = await worshipSignups(db);
		expect(list).toHaveLength(1);
		expect(JSON.stringify(list)).not.toMatch(/Riley|example\.org/);
		expect(list[0].jobs).toMatch(/choir/i);
	});

	it('asks for Joined first, and only a worship leader may press it', async () => {
		const id = await enquiry(['choir']);
		expect(await bringIn(db, LEAD, { id }, SALT, NOW)).toMatchObject({ ok: false, status: 400 });
		await setEnquiryStage(db, id, 'joined', 'Wren', NOW);
		const nobody = { rota: 'Sam', roles: ['volunteer' as const], by: 'Sam' };
		expect(await bringIn(db, nobody, { id }, SALT, NOW)).toMatchObject({ ok: false, status: 403 });
	});

	it('gives the worship role now and the choir place at their first sign-in', async () => {
		const id = await enquiry(['choir']);
		expect(placeOf({ job: 'choir', jobs: ['choir'] })).toBe('choir');
		await setEnquiryStage(db, id, 'joined', 'Wren', NOW);
		const r = await bringIn(db, LEAD, { id }, SALT, NOW);
		expect(r).toMatchObject({ ok: true });
		expect(r.ok && r.message).toMatch(/when they first sign in/);
		const role = db.raw
			.prepare(
				`SELECT team, level, kind FROM team_members WHERE subject = ? AND revoked_at IS NULL`
			)
			.get('riley.new@example.org');
		expect(role).toMatchObject({ team: 'worship', level: 'member', kind: 'email' });
		expect(await listChoir(db)).toHaveLength(0);

		// They sign in: the session hook settles the place.
		db.raw
			.prepare(
				`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
				 VALUES ('u-riley', 'Riley New', 'riley.new@example.org', 1, '2026-12-06', '2026-12-06')`
			)
			.run();
		expect(await settleBringIn(db, 'Riley.New@example.org', SALT, NOW)).toBe(1);
		expect((await listChoir(db)).map((m) => m.person)).toEqual(['guest:u-riley']);
		// Nothing left waiting: a second sign-in changes nothing.
		expect(await settleBringIn(db, 'riley.new@example.org', SALT, NOW)).toBe(0);
	});

	it('a phone sign-up needs an address typed by the leader', async () => {
		const id = await enquiry(['choir'], '0123 456 7890');
		await setEnquiryStage(db, id, 'joined', 'Wren', NOW);
		expect(await bringIn(db, LEAD, { id }, SALT, NOW)).toMatchObject({
			ok: false,
			field: 'email'
		});
		expect(
			await bringIn(db, LEAD, { id, email: 'riley.phone@example.org' }, SALT, NOW)
		).toMatchObject({ ok: true });
	});
});

describe('one Creative team list', () => {
	const people = [
		person({ rota: 'Morgan', creativeRota: true }),
		person({ rota: 'Cara', email: 'cara@example.org', status: 'Not on rota' }),
		person({ rota: 'Sam' }),
		person({ rota: 'Jordan' }),
		person({ rota: 'Gone', creativeRota: true, until: '2026-01-01' })
	];
	const training = [
		{ name: 'Sam Example', photo: 'Trained', video: '' },
		{ name: 'Jordan Example', photo: '', video: '' }
	];
	const roles = [
		{ subject: 'cara@example.org', kind: 'email' as const, name: 'Cara' },
		{ subject: 'lena@example.org', kind: 'email' as const, name: 'Lena' }
	];

	it('is Roster S, Roles members and Photo or Video marks, never someone who left', () => {
		const t = creativeTeam(people, training, roles, '2026-12-06');
		expect(t.rota).toEqual(['Morgan', 'Cara', 'Sam']);
		expect(t.why.Cara).toEqual(['Roles']);
		expect(t.why.Sam).toEqual(['Photo mark']);
		expect(t.offRoster).toEqual([{ name: 'Lena' }]);
	});

	it('is the pool the Photo and Video cover list draws from', () => {
		const services = [
			{
				id: 's1',
				date: '2026-12-13',
				special: false,
				standby: '',
				away: [],
				slots: { photo: '', video: '' }
			}
		] as unknown as Parameters<typeof fillCandidates>[0];
		const all = [
			{
				name: 'Sam Example',
				camera: '',
				sound: '',
				pro: '',
				stream: '',
				photo: 'Trained',
				video: '',
				note: ''
			}
		];
		const t = creativeTeam(people, training, roles, '2026-12-06');
		const open = fillCandidates(
			services,
			people,
			all,
			9,
			new Map(),
			new Set(['s1:photo']),
			undefined,
			new Set(t.rota)
		);
		const photo = open.find((g) => g.slot === 'photo');
		expect(photo?.candidates.map((c) => c.name)).toContain('Sam');
		expect(photo?.candidates.map((c) => c.name)).not.toContain('Jordan');
	});
});

describe("a guardian's switch", () => {
	function child(rota: string, status: string) {
		for (const table of ['people', 'av_people'])
			db.raw
				.prepare(
					table === 'people'
						? `INSERT INTO people (rota, full, status, email, guardian, sort) VALUES (?, ?, ?, '', 'parent@example.org', 0)`
						: `INSERT INTO av_people (rota, full, status, email, guardian, changed_at, changed_by)
						   VALUES (?, ?, ?, '', 'parent@example.org', '2026-11-01T00:00:00Z', 'test')`
				)
				.run(rota, rota, status);
	}

	it('names a child on no rota yet, so the switch can grey them', async () => {
		child('Kid A', 'Not on rota');
		child('Kid B', 'On rota');
		expect(await waitingChildren(db, ['Kid A', 'Kid B'], undefined)).toEqual(['Kid A']);
		expect(await waitingChildren(db, [], undefined)).toEqual([]);
	});
});
