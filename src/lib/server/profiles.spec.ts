// Member profiles over the real migrations (node:sqlite) and the fixture rota (placeholder
// names): what is saved, what others may see, avatars, coordinator hides and the sync.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { checkPhone, checkText, cropSquare, EMPTY_TEXT, PROFILE_LIMITS } from '#lib/profiles.js';
import { filterPeople, fitsName, withSurname } from '#lib/people-list.js';
import type { Snapshot } from '#lib/rota-types.js';
import { fakeJpeg, fakeWebp, memoryBucket } from './avatar.testutil';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveStaff, publishStaff } from './church-staff';
import { listPeople, upsertSnapshot } from './db';
import { addTeamMember } from './team-members';
import {
	checkAvatarFile,
	dismissNudge,
	faceOf,
	getProfile,
	isEmptyProfile,
	loadDirectory,
	loadFaces,
	nameTaken,
	removePicture,
	saveDrawn,
	savePhoto,
	saveSharing,
	saveText,
	setHidden,
	visiblePhoto
} from './profiles';

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
	// The fixture's coordinators are not on its Roster: name one who is.
	await db
		.prepare(`UPDATE meta SET value = json_set(value, '$.coordinators', 'Pat') WHERE key = 'setup'`)
		.run();
});

const directory = (person = 'Sam', moderate = false) => loadDirectory(db, { person, moderate });
const card = async (rota: string, moderate = false) =>
	(await directory('Sam', moderate)).find((p) => p.rota === rota)!;

const photo = () => ({
	big: { mime: 'image/webp', bytes: fakeWebp(256) },
	small: { mime: 'image/jpeg', bytes: fakeJpeg(96) }
});

describe('the team directory', () => {
	it('lists the team with no contact details by default, leaders first', async () => {
		const all = await directory();
		expect(all.map((p) => p.rota)).not.toContain('Drew'); // Paused
		expect(all.every((p) => p.email === '' && p.phone === '')).toBe(true);
		expect(JSON.stringify(all)).not.toMatch(/@example\.com/);
		expect(all[0]).toMatchObject({ rota: 'Pat', coordinator: true, tags: ['AV leader'] });
		const firstOther = all.findIndex((p) => !p.coordinator);
		expect(all.slice(firstOther).some((p) => p.coordinator)).toBe(false);
		expect(all.find((p) => p.rota === 'Sam')!.you).toBe(true);
		expect(all.find((p) => p.rota === 'Sam')!.jobs.map((j) => `${j.label} ${j.level}`)).toContain(
			'Sound trained'
		);
		// Nothing about hiding unless the viewer may hide.
		expect(all.every((p) => p.hidden === null && p.has === null)).toBe(true);
		// Never away dates.
		expect(JSON.stringify(all)).not.toMatch(/away|2026-/i);
	});

	it('groups people by team, and lists a team lead who is off the AV rota', async () => {
		// Drew is Paused on the Roster: not listed until a team holds them.
		expect((await directory()).map((p) => p.rota)).not.toContain('Drew');
		await addTeamMember(
			db,
			{ subject: 'Drew', kind: 'rota', team: 'creative', level: 'lead' },
			'Pat'
		);
		const all = await directory();
		const drew = all.find((p) => p.rota === 'Drew')!;
		expect(drew).toMatchObject({ teams: ['creative'], leads: ['creative'] });
		expect(drew.tags).toContain('Creative leader');
		// The AV leader is on the AV team and leads it; an On rota volunteer is on AV.
		expect(all.find((p) => p.rota === 'Pat')).toMatchObject({ leads: ['av'] });
		expect(all.find((p) => p.rota === 'Pat')!.teams).toContain('av');
		expect(all.find((p) => p.rota === 'Sam')!.teams).toContain('av');
	});

	it('keeps people who share a name apart, on the Roster or off it', async () => {
		for (const subject of ['one@example.org', 'two@example.org'])
			await addTeamMember(
				db,
				{ subject, kind: 'email', team: 'worship', level: 'member', name: 'sam' },
				'Pat'
			);
		const all = await directory();
		const keys = all.map((p) => p.rota.toLowerCase());
		expect(new Set(keys).size).toBe(keys.length);
		const off = all.filter((p) => p.offRoster);
		expect(off.map((p) => p.rota)).toEqual(['sam (2)', 'sam (3)']);
		expect(off.map((p) => p.name)).toEqual(['sam', 'sam']);
		expect(all.find((p) => p.rota === 'Sam')!.offRoster).toBeUndefined();
	});

	it('groups a Photo or Video slot holder with no AV jobs as Creative, not AV', async () => {
		const snap = structuredClone(fixture) as Snapshot;
		const casey = snap.training.find((t) => t.name === 'Casey Example')!;
		Object.assign(casey, {
			camera: 'Not trained',
			sound: 'Not trained',
			pro: 'Not trained',
			stream: 'Not trained',
			photo: 'Not trained',
			video: 'Not trained'
		});
		for (const s of snap.services)
			for (const [k, v] of Object.entries(s.slots))
				if (v === 'Casey' && k !== 'photo') (s.slots as Record<string, string>)[k] = '';
		snap.services[snap.services.length - 1].slots.photo = 'Casey';
		await upsertSnapshot(db, snap);
		const all = await loadDirectory(db, { person: 'Sam', moderate: false }, '2026-12-01');
		expect(all.find((p) => p.rota === 'Casey')!.teams).toEqual(['creative']);
		// Someone with AV jobs stays on AV.
		expect(all.find((p) => p.rota === 'Sam')!.teams).toContain('av');
	});

	it('does not put someone off the AV rota on AV for a past AV slot (as Roles and teams)', async () => {
		const snap = structuredClone(fixture) as Snapshot;
		// Drew is Paused for AV, on the Creative rota, and ran sound on a recent Sunday.
		Object.assign(
			snap.people.find((p) => p.rota === 'Drew')!,
			{ creativeRota: true }
		);
		snap.services[snap.services.length - 1].slots.tradSound = 'Drew';
		await upsertSnapshot(db, snap);
		const all = await loadDirectory(db, { person: 'Sam', moderate: false }, '2026-12-01');
		expect(all.find((p) => p.rota === 'Drew')!.teams).toEqual(['creative']);
		// Someone On rota with the same kind of slot stays on AV.
		expect(all.find((p) => p.rota === 'Sam')!.teams).toContain('av');
	});

	it('shows only the contact field a person switched on', async () => {
		await saveSharing(db, 'Pat', { showEmail: true, showPhone: false, phone: '555 010 0000' });
		expect(await card('Pat')).toMatchObject({ email: 'pat@example.com', phone: '' });
		await saveSharing(db, 'Pat', { showEmail: false, showPhone: true, phone: '555 010 0000' });
		expect(await card('Pat')).toMatchObject({ email: '', phone: '555 010 0000' });
		// A switch with no number stays off.
		await saveSharing(db, 'Pat', { showEmail: false, showPhone: true, phone: '' });
		expect((await getProfile(db, 'Pat')).showPhone).toBe(false);
	});

	it('uses the display name and keeps the rota name', async () => {
		await saveText(db, 'Pat', { ...EMPTY_TEXT, displayName: 'Patty', bio: 'Hello' });
		expect(await card('Pat')).toMatchObject({ name: 'Patty Example', rota: 'Pat', bio: 'Hello' });
		const people = await listPeople(db);
		expect(nameTaken(people, 'Pat', 'sam')).toBe(true);
		expect(nameTaken(people, 'Pat', 'Pat')).toBe(false);
		expect(nameTaken(people, 'Pat', '')).toBe(false);
	});

	it('keeps profiles through a rota sync', async () => {
		await saveText(db, 'Pat', { ...EMPTY_TEXT, bio: 'Still here' });
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
		expect((await getProfile(db, 'Pat')).bio).toBe('Still here');
	});

	it('filters by team and by name', async () => {
		const all = await directory();
		expect(filterPeople(all, null, ' pa ').map((p) => p.rota)).toContain('Pat');
		const av = filterPeople(all, 'av', '');
		expect(av.length).toBeGreaterThan(0);
		expect(av.every((p) => p.teams.includes('av'))).toBe(true);
		expect(filterPeople(all, 'youth', '').every((p) => p.teams.includes('youth'))).toBe(true);
	});
	it('filters by job and by status, and the status is about the picked job', async () => {
		const all = await directory();
		const one = all.find((p) => p.jobs.length)!;
		const { job, level } = one.jobs[0];
		const other = level === 'trained' ? 'training' : 'trained';
		const names = (list: typeof all) => list.map((p) => p.rota);
		const onJob = filterPeople(all, null, '', job);
		expect(names(onJob)).toContain(one.rota);
		expect(onJob.every((p) => p.jobs.some((j) => j.job === job))).toBe(true);
		expect(names(filterPeople(all, null, '', job, level))).toContain(one.rota);
		expect(names(filterPeople(all, null, '', job, other))).not.toContain(one.rota);
		expect(filterPeople(all, null, '', '', 'none').every((p) => !p.jobs.length)).toBe(true);
		// Nothing picked is the list as it was.
		expect(filterPeople(all, null, '')).toHaveLength(all.length);
	});

	it('has whoever is not on the schedule only for a leader, and only when looked for', async () => {
		const all = await loadDirectory(db, { person: 'Sam', moderate: false, all: true });
		const plain = await directory();
		const names = (list: typeof all) => list.map((p) => p.rota);
		expect(all.find((p) => p.rota === 'Drew')).toMatchObject({ off: true, teams: [], email: '' });
		expect(names(filterPeople(all, null, ''))).toEqual(names(plain));
		expect(names(filterPeople(all, null, 'dre'))).toContain('Drew');
		expect(names(filterPeople(all, null, '', '', 'off'))).toEqual(names(all.filter((p) => p.off)));
		expect(names(filterPeople(all, null, '', '', 'none'))).not.toContain('Drew');
	});
});

describe('avatars', () => {
	it('takes only square files of the right size with no camera details', () => {
		const ok = (bytes: Uint8Array, mime: string) => checkAvatarFile({ mime, bytes }, 256, 1000);
		expect(ok(fakeWebp(256), 'image/webp')).toBeNull();
		expect(ok(fakeJpeg(256), 'image/jpeg')).toBeNull();
		expect(ok(fakeJpeg(256), 'image/webp')).toBe('type');
		expect(ok(new TextEncoder().encode('<svg/>'), 'image/svg+xml')).toBe('type');
		expect(ok(fakeWebp(512), 'image/webp')).toBe('size');
		expect(ok(fakeJpeg(256, 200), 'image/jpeg')).toBe('size');
		expect(ok(fakeJpeg(256, 256, { exif: true }), 'image/jpeg')).toBe('metadata');
		expect(ok(fakeWebp(256, 256, { exif: true }), 'image/webp')).toBe('metadata');
		expect(ok(new Uint8Array(2000), 'image/jpeg')).toBe('too-big');
		expect(checkAvatarFile(null, 256, 1000)).toBe('no-file');
	});

	it('stores both sizes, and replacing or removing drops the old files', async () => {
		const { files, bucket } = memoryBucket();
		const a = await savePhoto(db, bucket, 'Pat', photo());
		if (!a.ok) throw new Error(a.problem);
		expect([...files.keys()]).toEqual([`avatars/${a.id}/256`, `avatars/${a.id}/96`]);
		expect(faceOf(await getProfile(db, 'Pat'))).toEqual({ kind: 'photo', id: a.id });
		const b = await savePhoto(db, bucket, 'Pat', photo());
		if (!b.ok) throw new Error(b.problem);
		expect(files.size).toBe(2);
		expect(await visiblePhoto(db, a.id)).toBeNull();
		await removePicture(db, bucket, 'Pat');
		expect(files.size).toBe(0);
		expect(faceOf(await getProfile(db, 'Pat'))).toBeNull();
	});

	it('stores nothing when a file is wrong', async () => {
		const { files, bucket } = memoryBucket();
		const r = await savePhoto(db, bucket, 'Pat', { ...photo(), small: null });
		expect(r).toEqual({ ok: false, problem: 'no-file' });
		expect(files.size).toBe(0);
		expect(isEmptyProfile(await getProfile(db, 'Pat'))).toBe(true);
	});

	it('offers drawn ones, and refuses anything else', async () => {
		const { bucket } = memoryBucket();
		const draw = (kind: string, emblem: string, tone: string) =>
			saveDrawn(db, bucket, 'Pat', { kind, emblem, tone });
		expect(await draw('emblem', 'peaks', 'sound')).toBe(true);
		expect((await loadFaces(db)).pat).toEqual({ kind: 'emblem', emblem: 'peaks', tone: 'sound' });
		expect(await draw('initial', '', 'video')).toBe(true);
		expect((await loadFaces(db)).pat).toEqual({ kind: 'initial', tone: 'video' });
		expect(await draw('photo', '', '')).toBe(false);
		expect(await draw('emblem', 'skull', '')).toBe(false);
		expect(await draw('initial', '', 'red')).toBe(false);
	});
});

describe('surnames and church staff photos', () => {
	const PHOTO = 'a'.repeat(32);
	const staff = async (name: string, photo = PHOTO) => {
		const s = await saveStaff(
			db,
			[{ id: 'one', name, title: 'Placeholder', email: '', photo }],
			'',
			'Sam'
		);
		if (!s.ok) throw new Error(s.problem);
		const p = await publishStaff(db, 'Sam', '');
		if (!p.ok) throw new Error(p.problem);
	};

	it('shows the Roster surname after the name people go by', async () => {
		expect((await card('Pat')).name).toBe('Pat Example');
		await saveText(db, 'Pat', { ...EMPTY_TEXT, displayName: 'Patty' });
		expect((await card('Pat')).name).toBe('Patty Example');
	});

	it('gives a person with no picture their published staff photo, and only them', async () => {
		await staff('Pastor Pat Example');
		const faces = await loadFaces(db);
		expect(faces.pat).toEqual({ kind: 'staff', id: PHOTO });
		expect(Object.values(faces).filter((f) => f.kind === 'staff')).toHaveLength(1);
	});

	it('never puts the staff photo over their own picture or a hidden one', async () => {
		await staff('Pat Example');
		const { bucket } = memoryBucket();
		const a = await savePhoto(db, bucket, 'Pat', photo());
		if (!a.ok) throw new Error(a.problem);
		expect((await loadFaces(db)).pat).toEqual({ kind: 'photo', id: a.id });
		expect(await setHidden(db, 'Sam', 'Pat', 'picture', true)).toBe(true);
		expect((await loadFaces(db)).pat).toBeUndefined();
	});

	it('matches nobody on a different surname or first name', async () => {
		await staff('Pat Other');
		expect((await loadFaces(db)).pat).toBeUndefined();
		await staff('Robin Example');
		expect((await loadFaces(db)).pat).toBeUndefined();
	});
});

describe('a leader hide', () => {
	it('hides the picture and words from everyone, deletes nothing and is audited', async () => {
		const { files, bucket } = memoryBucket();
		const a = await savePhoto(db, bucket, 'Pat', photo());
		if (!a.ok) throw new Error(a.problem);
		await saveText(db, 'Pat', { ...EMPTY_TEXT, displayName: 'Patty', bio: 'Words' });
		expect(await setHidden(db, 'Sam', 'Pat', 'picture', true)).toBe(true);
		expect(await setHidden(db, 'Sam', 'Pat', 'text', true)).toBe(true);
		expect((await loadFaces(db)).pat).toBeUndefined();
		expect(await visiblePhoto(db, a.id)).toBeNull();
		expect(await card('Pat')).toMatchObject({ name: 'Pat Example', bio: '', hidden: null });
		expect(await card('Pat', true)).toMatchObject({
			bio: '',
			hidden: { picture: true, text: true }
		});
		// A new picture does not get round the hide, and the hidden file is kept.
		await savePhoto(db, bucket, 'Pat', photo());
		await removePicture(db, bucket, 'Pat');
		expect(files.has(`avatars/${a.id}/256`)).toBe(true);
		expect((await getProfile(db, 'Pat')).pictureHidden).toBe(true);
		await setHidden(db, 'Sam', 'Pat', 'text', false);
		expect((await card('Pat')).bio).toBe('Words');
		const log = await db.prepare(`SELECT who, action FROM audit ORDER BY id`).all();
		expect(
			log.results.map((r) => `${(r as { who: string }).who} ${(r as { action: string }).action}`)
		).toEqual(['Sam profile.hide', 'Sam profile.hide', 'Sam profile.show']);
	});

	it('does nothing for someone with no profile', async () => {
		expect(await setHidden(db, 'Sam', 'Lee', 'text', true)).toBe(false);
	});
});

describe('the name the team sees', () => {
	it('adds the surname once, and writes out the letters that tell two people apart', () => {
		expect(withSurname('Jess', 'Jessica Sams')).toBe('Jess Sams');
		expect(withSurname('Jess Sams', 'Jessica Sams')).toBe('Jess Sams');
		expect(withSurname('Robin T', 'Robin Test')).toBe('Robin Test');
		expect(withSurname('Robin Te', 'Robin Test')).toBe('Robin Test');
		expect(withSurname('Mary Anne', 'Mary Anne Example')).toBe('Mary Anne Example');
		expect(withSurname('Robin', 'Robin')).toBe('Robin');
	});
});

describe('finding a name as it is typed', () => {
	it('fits word by word, in order, and a last initial stands for the whole name', () => {
		expect(fitsName('Sam Example', 'sa')).toBe(true);
		expect(fitsName('Sam Example', 'Sam ex')).toBe(true);
		expect(fitsName('Sam E.', 'Sam Example')).toBe(true);
		expect(fitsName('Sam Example', 'example')).toBe(false);
		expect(fitsName('Sam E.', 'Sam Test')).toBe(false);
		expect(fitsName('Sam', 'Sam Example')).toBe(false);
		expect(fitsName('Sam Example', '  ')).toBe(false);
	});
});

describe('words and numbers', () => {
	it('keeps plain text within its limits', () => {
		const r = checkText({ displayName: '  Pa‮t ', bio: 'a\r\n\r\n\r\n\r\nb' });
		expect(r.ok && r.value).toMatchObject({ displayName: 'Pat', bio: 'a\n\nb' });
		const long = checkText({ bio: 'x'.repeat(PROFILE_LIMITS.bio + 1) });
		expect(long.ok).toBe(false);
	});

	it('takes a phone number or nothing', () => {
		expect(checkPhone('')).toEqual({ ok: true, value: '' });
		expect(checkPhone('(555) 010-0000').ok).toBe(true);
		expect(checkPhone('ring me').ok).toBe(false);
		expect(checkPhone('123').ok).toBe(false);
	});

	it('crops a square inside the picture', () => {
		expect(cropSquare(400, 300, 1, 0.5, 0.5)).toEqual({ sx: 50, sy: 0, side: 300 });
		expect(cropSquare(400, 300, 2, 1, 1)).toEqual({ sx: 250, sy: 150, side: 150 });
		expect(cropSquare(400, 300, 9, -1, 2).side).toBe(75);
	});

	it('remembers the nudge was put away', async () => {
		expect((await getProfile(db, 'Sam')).nudged).toBe(false);
		await dismissNudge(db, 'Sam');
		expect((await getProfile(db, 'Sam')).nudged).toBe(true);
	});
});
