// Shoot reminders over the real migrations (node:sqlite): each step's time and window, once only,
// a late claim skipping past steps, the per-person switch, the upload and kit conditions, For you
// and push (fake sender, quiet hours, words with no other name), and the leaders' short-handed
// row. A fake clock throughout. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import { KIND_META } from '#lib/notices.js';
import { messageFor, pushable } from '#lib/push-rules.js';
import {
	dueSteps,
	defaultReminderWords,
	reminderFacts,
	reminderText,
	resolveReminderWords,
	shortHandedWords,
	stepTimings,
	type ReminderStep
} from '#lib/shoot-reminders.js';
import { adminQueue } from '#lib/admin-queue.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { FOR_YOU_SOURCES, forYou, type ForYouViewer } from './for-you';
import { takeItem } from './gear-loans';
import { b64url } from './push-crypto';
import {
	PUSH_SOURCES,
	sendPush,
	setPushMode,
	subscribe,
	type PushDeps,
	type PushEnv
} from './push';
import { addGear } from './search/seed.testutil';
import {
	archiveReminderWords,
	publishReminderWords,
	readReminderWords,
	runShootReminders,
	saveReminderWords,
	setShootReminders,
	shootReminderRows,
	shootRemindersOn,
	shortHandedForQueue
} from './shoot-reminders';
import { shootsForQueue } from './shoot-pipeline';
import { claimShoot, createShoot, markUploaded, setShootStatus, unclaimShoot } from './shoots';
import { defaultReminderItems } from '#lib/shoot-reminders.js';

// A Saturday shoot, 9:30 to 11:00 in the morning, in winter (EST, UTC-5).
const DATE = '2026-12-19';
const at = (iso: string) => new Date(iso);
const T = {
	soon: '2026-12-16T23:00:00Z', // Wed 6pm
	prep: '2026-12-18T22:00:00Z', // Fri 5pm
	go: '2026-12-19T13:00:00Z', // Sat 8:00am (90 minutes before 9:30)
	backup: '2026-12-19T17:00:00Z', // Sat noon (end 11:00 + 1h)
	upload: '2026-12-21T23:00:00Z', // Mon 6pm (upload by Tue 22nd)
	kit: '2026-12-20T15:00:00Z' // Sun 10am
};

let db: ReturnType<typeof memoryD1>;

const form = (over: Record<string, unknown> = {}) => ({
	title: 'Advent concert',
	date: DATE,
	start: '09:30',
	endTime: '11:00',
	place: 'Sanctuary',
	kind: 'both',
	needs: 2,
	brief: '',
	albumUrl: '',
	uploadBy: over.date ? '' : '2026-12-22',
	...over
});

async function post(over: Record<string, unknown> = {}) {
	const r = await createShoot(db, form(over), 'Sam');
	if (!r.ok) throw new Error(r.problem);
	return r.shoot;
}
const claim = async (id: string, person: string, job = 'photo', when = '2026-12-10') => {
	const r = await claimShoot(db, id, person, job, when, at(`${when}T15:00:00Z`));
	if (!r.ok) throw new Error(r.reason);
};
const steps = async (person: string) =>
	(
		await db
			.prepare(`SELECT step FROM shoot_reminders WHERE person = ? ORDER BY created_at, step`)
			.bind(person)
			.all<{ step: string }>()
	).results.map((r) => r.step);

beforeEach(() => {
	db = memoryD1();
});

describe('when each step is due', () => {
	const s = {
		date: DATE,
		start: '09:30',
		endTime: '11:00' as string | null,
		uploadBy: '2026-12-22' as string | null
	};

	it('puts each step at its church-clock time, with its window', () => {
		const by = Object.fromEntries(stepTimings(s).map((t) => [t.step, t]));
		for (const step of Object.keys(T) as ReminderStep[])
			expect(by[step].at.toISOString()).toBe(`${T[step].slice(0, 19)}.000Z`);
		// Windows: a step is sent from its moment to the window's end, not before and not long after.
		expect(by.go.until.getTime() - by.go.at.getTime()).toBe(90 * 60_000);
	});

	it('follows daylight saving from the time zone, not a fixed offset', () => {
		const summer = stepTimings({ ...s, date: '2026-07-18', uploadBy: null });
		const go = summer.find((t) => t.step === 'go')!;
		// 9:30 EDT is 13:30Z; 90 minutes earlier is 12:00Z (winter would be 13:00Z).
		expect(go.at.toISOString()).toBe('2026-07-18T12:00:00.000Z');
	});

	it('has no upload step without an upload date, and an end time is optional', () => {
		const t = stepTimings({ ...s, uploadBy: null, endTime: null });
		expect(t.map((x) => x.step)).toEqual(['soon', 'prep', 'go', 'backup', 'kit']);
		// No end time: three hours after the start, plus the hour.
		expect(t.find((x) => x.step === 'backup')!.at.toISOString()).toBe('2026-12-19T18:30:00.000Z');
	});

	it('is due only inside the window, and upload and kit have their own conditions', () => {
		const claimRow = { uploadedAt: null as string | null };
		expect(dueSteps(s, claimRow, false, at('2026-12-16T22:59:00Z'))).toEqual([]);
		expect(dueSteps(s, claimRow, false, at(T.soon))).toEqual(['soon']);
		expect(dueSteps(s, claimRow, false, at('2026-12-17T11:00:01Z'))).toEqual([]);
		expect(dueSteps(s, claimRow, false, at(T.upload))).toEqual(['upload']);
		expect(dueSteps(s, { uploadedAt: '2026-12-20T00:00:00Z' }, false, at(T.upload))).toEqual([]);
		expect(dueSteps(s, claimRow, false, at(T.kit))).toEqual([]);
		expect(dueSteps(s, claimRow, true, at(T.kit))).toEqual(['kit']);
	});
});

describe('running the pull', () => {
	it('makes a step once, however often it runs', async () => {
		const shoot = await post();
		await claim(shoot.id, 'Jordan');
		expect(await runShootReminders(db, at(T.soon))).toBe(1);
		expect(await runShootReminders(db, at(T.soon))).toBe(0);
		expect(await runShootReminders(db, at('2026-12-17T01:00:00Z'))).toBe(0);
		expect(await steps('Jordan')).toEqual(['soon']);
	});

	it('runs the whole lead-up for one claim, each step at its time', async () => {
		const shoot = await post();
		await claim(shoot.id, 'Jordan', 'video');
		for (const t of Object.values(T)) await runShootReminders(db, at(t));
		// Kit needs a loan, so five of the six.
		expect((await steps('Jordan')).sort()).toEqual(['backup', 'go', 'prep', 'soon', 'upload']);
	});

	it('skips steps already past for a late claim', async () => {
		const shoot = await post();
		await claim(shoot.id, 'Jordan', 'photo', '2026-12-18');
		// Claimed on the Friday: the Friday evening run makes prep, never "a few days out".
		await runShootReminders(db, at(T.prep));
		expect(await steps('Jordan')).toEqual(['prep']);
		// Claimed on the morning: only "time to go" is left.
		await claim(shoot.id, 'Pat', 'video', '2026-12-19');
		await runShootReminders(db, at('2026-12-19T13:20:00Z'));
		expect(await steps('Pat')).toEqual(['go']);
	});

	it('stays quiet for a shoot with no claims and never throws on a broken database', async () => {
		await post();
		expect(await runShootReminders(db, at(T.soon))).toBe(0);
		const broken = {
			prepare: () => {
				throw new Error('down');
			}
		} as unknown as D1Database;
		expect(await runShootReminders(broken, at(T.soon))).toBe(0);
	});

	it('leaves an archived shoot alone', async () => {
		const shoot = await post();
		await claim(shoot.id, 'Jordan');
		db.raw.prepare(`UPDATE shoots SET status = 'archived' WHERE id = ?`).run(shoot.id);
		expect(await runShootReminders(db, at(T.soon))).toBe(0);
	});

	it('makes the upload step only while the claim is not marked uploaded, and only with an upload date', async () => {
		const withDate = await post();
		const noDate = await post({ title: 'No date', uploadBy: '' });
		await claim(withDate.id, 'Jordan');
		await claim(noDate.id, 'Jordan');
		await claim(withDate.id, 'Pat');
		await markUploaded(db, withDate.id, 'Pat', '', '', at('2026-12-19T20:00:00Z'));
		await runShootReminders(db, at(T.upload));
		const rows = db.raw
			.prepare(`SELECT person, shoot_id FROM shoot_reminders WHERE step = 'upload'`)
			.all() as { person: string; shoot_id: string }[];
		expect(rows).toEqual([{ person: 'Jordan', shoot_id: withDate.id }]);
	});

	it('makes the kit step only for someone holding kit taken for that shoot', async () => {
		await addGear(db, 'body01', 'Camera body A', 'Church camera', { job: 'photo' });
		const shoot = await post();
		await claim(shoot.id, 'Jordan');
		await claim(shoot.id, 'Pat');
		await takeItem(db, 'body01', 'Jordan', {
			today: '2026-12-18',
			shootId: shoot.id,
			dueOn: '2026-12-21',
			now: at('2026-12-18T20:00:00Z')
		});
		await runShootReminders(db, at(T.kit));
		expect(await steps('Jordan')).toEqual(['kit']);
		expect(await steps('Pat')).toEqual([]);
	});
});

describe('the person’s own switch', () => {
	it('stops showing a reminder once the person gave the spot back or the shoot was archived', async () => {
		const shoot = await post();
		await claim(shoot.id, 'Jordan');
		await claim(shoot.id, 'Pat');
		await runShootReminders(db, at(T.soon));
		expect((await shootReminderRows(db, 'Jordan', DATE)).length).toBe(1);
		await unclaimShoot(db, shoot.id, 'Jordan', at('2026-12-17T12:00:00Z'));
		expect(await shootReminderRows(db, 'Jordan', DATE)).toEqual([]);
		expect((await shootReminderRows(db, 'Pat', DATE)).length).toBe(1);
		await setShootStatus(db, shoot.id, 'archived', 'Sam');
		expect(await shootReminderRows(db, 'Pat', DATE)).toEqual([]);
	});

	it('defaults to on, and off makes nothing and shows nothing', async () => {
		const shoot = await post();
		await claim(shoot.id, 'Jordan');
		await claim(shoot.id, 'Pat');
		expect(await shootRemindersOn(db, 'Jordan')).toBe(true);
		await runShootReminders(db, at(T.soon));
		expect((await shootReminderRows(db, 'Jordan', DATE)).length).toBe(1);
		await setShootReminders(db, 'Jordan', false);
		expect(await shootRemindersOn(db, 'Jordan')).toBe(false);
		// Already made, now hidden from the list (so also from push).
		expect(await shootReminderRows(db, 'Jordan', DATE)).toEqual([]);
		await runShootReminders(db, at(T.prep));
		expect(await steps('Jordan')).toEqual(['soon']);
		expect(await steps('Pat')).toEqual(['soon', 'prep']);
		await setShootReminders(db, 'Jordan', true);
		expect((await shootReminderRows(db, 'Jordan', DATE)).length).toBe(1);
	});
});

describe('For you and push', () => {
	const viewer = (rota: string, now: string): ForYouViewer => ({
		rota,
		roles: ['volunteer', 'creative:member'] as AnyRole[],
		today: now.slice(0, 10),
		now
	});

	it('is a For you item for the claimant only, with the note’s own link', async () => {
		const shoot = await post();
		await claim(shoot.id, 'Jordan', 'video');
		await runShootReminders(db, at(T.prep));
		const mine = (await forYou(db, viewer('Jordan', T.prep))).items.filter(
			(i) => i.kind === 'shoot-reminder'
		);
		expect(mine).toHaveLength(1);
		expect(mine[0].title).toBe('Getting ready for Advent concert');
		expect(mine[0].href).toBe(`/my/shoots/card/video?shoot=${shoot.id}`);
		expect(mine[0].unread).toBe(true);
		const other = await forYou(db, viewer('Pat', T.prep));
		expect(other.items.filter((i) => i.kind === 'shoot-reminder')).toHaveLength(0);
	});

	it('links go to /my, upload to /my/shoots and kit to /my/kit', async () => {
		await addGear(db, 'body01', 'Camera body A', 'Church camera', { job: 'photo' });
		const shoot = await post();
		await claim(shoot.id, 'Jordan');
		await takeItem(db, 'body01', 'Jordan', {
			today: '2026-12-18',
			shootId: shoot.id,
			dueOn: '2026-12-21',
			now: at('2026-12-18T20:00:00Z')
		});
		for (const t of [T.go, T.upload, T.kit]) await runShootReminders(db, at(t));
		const rows = db.raw.prepare(`SELECT step, href FROM shoot_reminders ORDER BY step`).all() as {
			step: string;
			href: string;
		}[];
		expect(rows).toEqual([
			{ step: 'go', href: '/my' },
			{ step: 'kit', href: '/my/kit' },
			{ step: 'upload', href: '/my/shoots' }
		]);
	});

	it('is pushable, with push words that carry only the shoot’s and the reader’s own facts', async () => {
		expect(KIND_META['shoot-reminder'].push).toBe(true);
		expect(PUSH_SOURCES.map((s) => s.kind)).toContain('shoot-reminder');
		expect(FOR_YOU_SOURCES.find((s) => s.kind === 'shoot-reminder')?.cap).toBe('shoots.read');
		const shoot = await post({ place: 'Fellowship hall' });
		await claim(shoot.id, 'Jordan');
		await claim(shoot.id, 'Pat', 'video');
		await runShootReminders(db, at(T.go));
		const items = (
			await forYou(db, viewer('Jordan', T.go), FOR_YOU_SOURCES, { everything: true })
		).items.filter((i) => i.kind === 'shoot-reminder');
		expect(items.every(pushable)).toBe(true);
		const m = messageFor(items, 1);
		expect(m.title).toBe('Advent concert starts soon');
		expect(m.body).toContain('Arrive by 9:15 am');
		expect(m.body).toContain('Fellowship hall');
		expect(`${m.title} ${m.body}`).not.toMatch(/Pat|Sam/);
		// A reminder already read is not pushed again.
		expect(pushable({ ...items[0], unread: false })).toBe(false);
	});

	describe('sent to a phone', () => {
		let env: PushEnv;
		let keys: { p256dh: string; auth: string };
		let sent: string[];
		const DAY = at('2026-12-19T13:30:00Z'); // 8:30am Saturday, church time
		const NIGHT = at('2026-12-19T03:00:00Z'); // 10pm Friday
		const fetcher: typeof fetch = async (url) => {
			sent.push(String(url));
			return new Response(null, { status: 201 });
		};
		const deps = (now: Date): PushDeps => ({ db, env, now, fetcher });

		beforeEach(async () => {
			const sign = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
				'sign',
				'verify'
			])) as CryptoKeyPair;
			const dh = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
				'deriveBits'
			])) as CryptoKeyPair;
			keys = {
				p256dh: b64url(await crypto.subtle.exportKey('raw', dh.publicKey)),
				auth: b64url(crypto.getRandomValues(new Uint8Array(16)))
			};
			env = {
				VAPID_PUBLIC_KEY: b64url(await crypto.subtle.exportKey('raw', sign.publicKey)),
				VAPID_PRIVATE_KEY: (await crypto.subtle.exportKey('jwk', sign.privateKey)).d!,
				PUBLIC_ORIGIN: 'https://hub.example'
			};
			sent = [];
			await seedRota(db, structuredClone(fixture) as unknown as Snapshot);
			const email = (
				fixture as unknown as { people: { rota: string; email: string }[] }
			).people.find((p) => p.rota === 'Jordan')!.email;
			db.raw
				.prepare(
					`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
					 VALUES ('u-jordan', 'u-jordan', ?, 1, '2026-11-01', '2026-11-01')`
				)
				.run(email);
			db.raw
				.prepare(
					`INSERT INTO team_members (subject, kind, team, level, source, granted_by, granted_at)
					 VALUES ('jordan', 'rota', 'creative', 'member', 'seed', 'Sam', '2026-11-01')`
				)
				.run();
			await setPushMode(db, 'on', '', 'Sam');
			await subscribe(
				deps(DAY),
				{
					person: 'Jordan',
					userId: 'u-jordan',
					sessionId: 's1',
					userAgent: 'Mozilla/5.0 (iPhone) Safari/605'
				},
				{ endpoint: 'https://fcm.googleapis.com/fcm/send/a', keys }
			);
			sent = [];
			const shoot = await post();
			await claim(shoot.id, 'Jordan');
			await runShootReminders(db, at(T.go));
		});

		it('holds it in quiet hours, then sends it once the morning comes', async () => {
			expect(await sendPush(deps(NIGHT))).toEqual({ people: 0 });
			expect(sent).toHaveLength(0);
			expect(await sendPush(deps(DAY))).toEqual({ people: 1 });
			expect(sent).toHaveLength(1);
			// Once: the same reminder is not sent again.
			await sendPush(deps(DAY));
			expect(sent).toHaveLength(1);
		});

		it('sends nothing to someone who switched the reminders off', async () => {
			await setShootReminders(db, 'Jordan', false);
			expect(await sendPush(deps(DAY))).toEqual({ people: 0 });
			expect(sent).toHaveLength(0);
		});
	});
});

describe('the words', () => {
	it('fills the tokens from the shoot only, and falls back on empty or missing words', () => {
		const facts = reminderFacts({
			title: 'Advent concert',
			place: '',
			date: DATE,
			start: '09:30',
			endTime: '11:00',
			uploadBy: '2026-12-22'
		});
		const w = defaultReminderWords();
		expect(reminderText('soon', w, facts).body).toContain('Sat, Dec 19, 9:30 am to 11:00 am');
		expect(reminderText('soon', w, facts).body).toContain('at the church');
		expect(reminderText('upload', w, facts).body).toBe(
			'Due Tue, Dec 22. Add yours to the album, then mark them uploaded.'
		);
		expect(
			resolveReminderWords({
				items: [{ id: 'prep', title: 'Charge up', body: 'Winter: gloves too.' }]
			}).prep
		).toEqual({ title: 'Charge up', body: 'Winter: gloves too.' });
		// An item that is not a step, an archived one and empty words change nothing.
		const same = resolveReminderWords({
			items: [
				{ id: 'extra', title: 'X', body: 'Y' },
				{ id: 'go', title: 'Hidden', body: 'Hidden', archived: true }
			]
		});
		expect(same.go).toEqual(w.go);
		expect(resolveReminderWords(undefined)).toEqual(w);
		expect(w.prep.body).toMatch(/Charge your batteries/);
		expect(w.backup.title).toMatch(/Back up/);
	});

	it('uses the published list, and a new run picks it up while old notes keep their words', async () => {
		const shoot = await post();
		await claim(shoot.id, 'Jordan');
		await runShootReminders(db, at(T.soon));
		const items = defaultReminderItems().map((i) =>
			i.id === 'prep' ? { ...i, title: 'Winter prep for {title}', body: 'Bring gloves.' } : i
		);
		expect((await saveReminderWords(db, items, 'Winter tips', 'Sam')).ok).toBe(true);
		// A draft is not live yet.
		expect((await readReminderWords(db)).prep.title).toBe('Getting ready for {title}');
		expect((await publishReminderWords(db, 'Sam', 'Winter tips')).ok).toBe(true);
		await runShootReminders(db, at(T.prep));
		const prep = (await shootReminderRows(db, 'Jordan', DATE)).find((r) => r.step === 'prep')!;
		expect(prep.title).toBe('Winter prep for Advent concert');
		const soon = (await shootReminderRows(db, 'Jordan', DATE)).find((r) => r.step === 'soon')!;
		expect(soon.title).toBe('Advent concert is coming up');
		// Putting the list away brings the built-in words back.
		await archiveReminderWords(db, 'Sam');
		expect((await readReminderWords(db)).prep.title).toBe('Getting ready for {title}');
	});
});

describe('leaders: a shoot short of people', () => {
	const roles = ['volunteer', 'coordinator'] as AnyRole[];

	it('lists a shoot within three days with open spots, for shoots.manage only', async () => {
		const near = await post({ title: 'Christmas Eve', date: '2026-12-24', needs: 2 });
		await post({ title: 'Far away', date: '2026-12-30' });
		const full = await post({ title: 'Full house', date: '2026-12-23', needs: 1 });
		await claim(near.id, 'Jordan');
		await claim(full.id, 'Pat');
		const rows = await shortHandedForQueue(db, roles, '2026-12-22');
		expect(rows).toEqual([{ id: near.id, title: 'Christmas Eve', date: '2026-12-24', open: 1 }]);
		expect(await shortHandedForQueue(db, ['volunteer'] as AnyRole[], '2026-12-22')).toEqual([]);
		// Not within three days yet.
		expect(await shortHandedForQueue(db, roles, '2026-12-19')).toEqual([]);
		expect(shortHandedWords('Christmas Eve', 1).title).toBe('Christmas Eve still needs 1 person');
		expect(shortHandedWords('Christmas Eve', 3).title).toBe('Christmas Eve still needs 3 people');
	});

	it('is one hub-only Needs you row, never a For you push or notice kind', async () => {
		const near = await post({ title: 'Christmas Eve', date: '2026-12-24', needs: 2 });
		const shoots = await shootsForQueue(db, roles, '2026-12-22');
		expect(shoots.filter((s) => s.open)).toHaveLength(1);
		const rows = adminQueue({
			cant: [],
			asked: 0,
			offers: [],
			weeks: [],
			enquiries: 0,
			signOffs: [],
			sync: 'ok',
			shoots
		}).filter((i) => i.key === 'shoots');
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			title: 'Christmas Eve still needs 2 people',
			href: '/my/shoots'
		});
		expect(near.id).toBeTruthy();
		// No push source or kind exists for it.
		expect(PUSH_SOURCES.map((s) => s.kind).filter((k) => String(k).includes('short'))).toEqual([]);
	});
});
