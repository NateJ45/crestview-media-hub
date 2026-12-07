// Licensing (docs/REFERENCE.md "Licensing") over the real migrations (node:sqlite). Placeholder songs and
// licences only: invented titles, never a real song, price, account or login.
import { beforeEach, describe, expect, it } from 'vitest';
import { adminQueue, queueInputFrom } from '#lib/admin-queue.js';
import {
	cleanLicenceInput,
	cleanSongInput,
	csvCell,
	daysUntil,
	dueLicences,
	looksPrivate,
	rangeOf,
	renewalState,
	renewalWords,
	songReport,
	summaryCsv,
	titleKey,
	usesCsv,
	type Song,
	type SongUse
} from '#lib/licensing.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	archiveUse,
	restoreUse,
	createLicence,
	licencesDue,
	listLicences,
	listSongs,
	logUse,
	setLicenceArchived,
	setSongArchived,
	songSuggestions,
	updateLicence,
	updateSong,
	usesBetween,
	type SuggestionSource
} from './licensing';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const base = {
	writers: '',
	ccli: '',
	covered: 'unchecked',
	date: '2026-11-01',
	service: 'Traditional',
	streamed: false,
	recorded: false
};

describe('titles, input and the report', () => {
	it('matches titles with case, accents and punctuation ignored', () => {
		expect(titleKey('  Amber   Hills! ')).toBe(titleKey('amber hills'));
		expect(titleKey('Café Lights')).toBe(titleKey('cafe lights'));
		expect(titleKey('...')).toBe('');
	});

	it('cleans a song and says what is wrong in words', () => {
		expect(cleanSongInput({ title: ' ', writers: '', ccli: '', covered: 'yes' }).ok).toBe(false);
		const bad = cleanSongInput({
			title: 'Quiet Harbour',
			writers: '',
			ccli: 'abc',
			covered: 'maybe'
		});
		expect(bad.ok).toBe(false);
		if (!bad.ok) expect(Object.keys(bad.problems).sort()).toEqual(['ccli', 'covered']);
		const ok = cleanSongInput({
			title: 'Quiet Harbour',
			writers: 'A. Writer',
			ccli: '123 456',
			covered: 'yes'
		});
		expect(ok.ok && ok.value.ccli).toBe('123456');
	});

	it('counts per song in range and flags streamed songs that are not checked', () => {
		const songs: Song[] = [
			{
				id: 'a',
				title: 'Amber Hills',
				writers: '',
				ccli: '1',
				covered: 'unchecked',
				archivedAt: null
			},
			{ id: 'b', title: 'Blue Door', writers: '', ccli: '', covered: 'yes', archivedAt: null },
			{ id: 'c', title: 'Cedar Row', writers: '', ccli: '', covered: 'unchecked', archivedAt: null }
		];
		const use = (id: string, songId: string, date: string, streamed = false): SongUse => ({
			id,
			songId,
			date,
			service: 'Traditional',
			streamed,
			recorded: false,
			source: 'leader'
		});
		const r = songReport(
			songs,
			[
				use('1', 'a', '2026-10-04', true),
				use('2', 'a', '2026-10-11'),
				use('3', 'b', '2026-10-11', true),
				use('4', 'c', '2026-10-11'),
				use('5', 'a', '2025-01-05', true)
			],
			'2026-10-01',
			'2026-10-31'
		);
		expect(r.lines.map((l) => [l.song.id, l.times, l.streamed])).toEqual([
			['a', 2, 1],
			['b', 1, 1],
			['c', 1, 0]
		]);
		expect(r.services).toBe(2);
		// Only the streamed song that is not checked; the unstreamed unchecked one is not flagged.
		expect(r.unchecked.map((s) => s.id)).toEqual(['a']);
	});

	it('writes a CSV that quotes, and never lets a cell run as a formula', () => {
		expect(csvCell('Hello, "you"')).toBe('"Hello, ""you"""');
		expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
		expect(csvCell('-5')).toBe('-5');
		const songs: Song[] = [
			{
				id: 'a',
				title: 'Amber Hills',
				writers: 'A. Writer',
				ccli: '42',
				covered: 'yes',
				archivedAt: null
			}
		];
		const uses: SongUse[] = [
			{
				id: '1',
				songId: 'a',
				date: '2026-10-04',
				service: 'Contemporary',
				streamed: true,
				recorded: false,
				source: 'order'
			}
		];
		const rep = summaryCsv(songReport(songs, uses, '2026-10-01', '2026-10-31'));
		expect(rep.split('\r\n')[0]).toContain('CCLI song number');
		expect(rep).toContain(
			'Amber Hills,42,A. Writer,1,1,0,2026-10-04,2026-10-04,Covered for streaming'
		);
		expect(usesCsv(songs, uses, '2026-10-01', '2026-10-31')).toContain(
			'2026-10-04,Contemporary,Amber Hills,42,Yes,No'
		);
	});

	it('takes the range from the address, else the last six months', () => {
		expect(rangeOf(new URL('http://x/?from=2026-01-01&to=2026-03-01'), '2026-12-04')).toEqual({
			from: '2026-01-01',
			to: '2026-03-01'
		});
		expect(rangeOf(new URL('http://x/?from=2026-03-01&to=2026-01-01'), '2026-12-04')).toEqual({
			from: '2026-06-04',
			to: '2026-12-04'
		});
		expect(rangeOf(new URL('http://x/?from=nope'), '2026-12-04').to).toBe('2026-12-04');
	});
});

describe('logging songs', () => {
	it('makes a song once and one use per song, day and service', async () => {
		const a = await logUse(db, 'Pat', { ...base, title: 'Amber Hills', streamed: true });
		const b = await logUse(db, 'Pat', { ...base, title: 'amber hills!', recorded: true });
		expect(a.ok && b.ok).toBe(true);
		expect(await listSongs(db)).toHaveLength(1);
		const uses = await usesBetween(db, '2026-01-01', '2026-12-31');
		expect(uses).toHaveLength(1);
		// The second time updates the flags rather than adding a row.
		expect(uses[0]).toMatchObject({ streamed: false, recorded: true });
		await logUse(db, 'Pat', { ...base, title: 'Amber Hills', service: 'Contemporary' });
		expect(await usesBetween(db, '2026-01-01', '2026-12-31')).toHaveLength(2);
	});

	it('fills a blank CCLI number from a later log but never overwrites one', async () => {
		await logUse(db, 'Pat', { ...base, title: 'Blue Door' });
		await logUse(db, 'Pat', {
			...base,
			title: 'Blue Door',
			ccli: '777',
			writers: 'B. Writer',
			date: '2026-11-08'
		});
		await logUse(db, 'Pat', { ...base, title: 'Blue Door', ccli: '999', date: '2026-11-15' });
		const [s] = await listSongs(db);
		expect(s).toMatchObject({ ccli: '777', writers: 'B. Writer' });
	});

	it('refuses a bad day, service or title', async () => {
		expect((await logUse(db, 'Pat', { ...base, title: 'X Song', date: '2026-02-31' })).ok).toBe(
			false
		);
		expect((await logUse(db, 'Pat', { ...base, title: 'X Song', service: 'Night' })).ok).toBe(
			false
		);
		expect((await logUse(db, 'Pat', { ...base, title: '' })).ok).toBe(false);
		expect(await listSongs(db)).toHaveLength(0);
	});

	it('archives instead of deleting, and an archived song still counts', async () => {
		const r = await logUse(db, 'Pat', { ...base, title: 'Cedar Row' });
		if (!r.ok) throw new Error('no');
		expect(await setSongArchived(db, 'Pat', r.songId, true)).toBe(true);
		const all = await listSongs(db);
		expect(all[0].archivedAt).toBeTruthy();
		const rep = songReport(
			all,
			await usesBetween(db, '2026-01-01', '2026-12-31'),
			'2026-01-01',
			'2026-12-31'
		);
		expect(rep.lines).toHaveLength(1);
		expect(await archiveUse(db, 'Pat', r.id)).toBe(true);
		expect(await usesBetween(db, '2026-01-01', '2026-12-31')).toHaveLength(0);
		expect(await archiveUse(db, 'Pat', r.id)).toBe(false);
		expect(await restoreUse(db, 'Pat', r.id)).toBe(true);
		expect(await usesBetween(db, '2026-01-01', '2026-12-31')).toHaveLength(1);
		expect(await restoreUse(db, 'Pat', r.id)).toBe(false);
	});

	it('will not bring a song back over a live one with the same title', async () => {
		const a = await logUse(db, 'Pat', { ...base, title: 'Cedar Row' });
		if (!a.ok) throw new Error('no');
		await setSongArchived(db, 'Pat', a.songId, true);
		await logUse(db, 'Pat', { ...base, title: 'Cedar Row', date: '2026-11-08' });
		expect(await setSongArchived(db, 'Pat', a.songId, false)).toBe(false);
	});

	it('edits a song and refuses a title another song has', async () => {
		const a = await logUse(db, 'Pat', { ...base, title: 'Amber Hills' });
		const b = await logUse(db, 'Pat', { ...base, title: 'Blue Door' });
		if (!a.ok || !b.ok) throw new Error('no');
		const clash = await updateSong(db, 'Pat', b.songId, {
			title: 'AMBER HILLS',
			writers: '',
			ccli: '',
			covered: 'yes'
		});
		expect(clash.ok).toBe(false);
		const ok = await updateSong(db, 'Pat', b.songId, {
			title: 'Blue Door',
			writers: 'W',
			ccli: '5',
			covered: 'yes'
		});
		expect(ok.ok).toBe(true);
	});

	it('audits ids and flags only, never a title or a name of a song', async () => {
		await logUse(db, 'Pat', {
			...base,
			title: 'Distinctive Placeholder Title',
			writers: 'Distinctive Writer'
		});
		const { results } = await db.prepare('SELECT detail FROM audit').all<{ detail: string }>();
		expect(results.length).toBeGreaterThan(0);
		for (const r of results) {
			expect(r.detail).not.toMatch(/Distinctive/);
		}
	});
});

describe('songs from the orders of worship', () => {
	const order = (items: { heading: string; title: string; kind: string }[]) =>
		JSON.stringify({
			type: 'order',
			header: [],
			items: items.map((i) => ({ ...i, who: '', hymn: null, notes: [] }))
		});
	async function doc(
		id: string,
		sunday: string,
		service: string,
		parsed: string,
		status = 'active'
	) {
		await db
			.prepare(
				`INSERT INTO worship_docs (id, status, sunday, service, kind, file_name, mime, bytes, sha256,
				 parsed, received_at, message_id, imported_at, updated_at, updated_by)
				 VALUES (?, ?, ?, ?, 'order', ?, 'x', 1, 'x', ?, 'x', ?, 'x', 'x', 'x')`
			)
			.bind(id, status, sunday, service, `${id}.docx`, parsed, id)
			.run();
	}

	it('offers only items read as songs with a printed title, never sermons or untitled ones', async () => {
		await doc(
			'd1',
			'2026-11-01',
			'Traditional',
			order([
				{ heading: 'SONG OF PRAISE', title: 'Amber Hills', kind: 'song' },
				{ heading: 'SONG OF RESPONSE', title: '', kind: 'song' },
				{ heading: 'SERMON MEDITATION', title: 'A Placeholder Reflection', kind: 'song' },
				{ heading: 'SCRIPTURE READING', title: 'Psalm 1', kind: 'scripture' }
			])
		);
		const s = await songSuggestions(db, '2026-10-01', '2026-11-30');
		expect(s.map((x) => x.title)).toEqual(['Amber Hills']);
		expect(s[0]).toMatchObject({ date: '2026-11-01', service: 'Traditional', source: 'order' });
	});

	it('leaves out archived documents, documents out of range and songs already logged', async () => {
		await doc(
			'd1',
			'2026-11-01',
			'Traditional',
			order([{ heading: 'HYMN', title: 'Amber Hills', kind: 'song' }])
		);
		await doc(
			'd2',
			'2026-11-08',
			'Traditional',
			order([{ heading: 'HYMN', title: 'Blue Door', kind: 'song' }]),
			'archived'
		);
		await doc(
			'd3',
			'2027-02-01',
			'Traditional',
			order([{ heading: 'HYMN', title: 'Cedar Row', kind: 'song' }])
		);
		expect((await songSuggestions(db, '2026-10-01', '2026-12-31')).map((x) => x.title)).toEqual([
			'Amber Hills'
		]);
		await logUse(db, 'Pat', { ...base, title: 'amber hills', source: 'order' });
		expect(await songSuggestions(db, '2026-10-01', '2026-12-31')).toEqual([]);
	});

	it('takes more sources through the same seam and dedupes between them', async () => {
		const fake: SuggestionSource = {
			name: 'planning-center',
			read: async () => [
				{
					title: 'Amber Hills',
					date: '2026-11-01',
					service: 'Traditional',
					source: 'planning-center',
					heading: ''
				},
				{
					title: 'Delta Bridge',
					date: '2026-11-01',
					service: 'Contemporary',
					source: 'planning-center',
					heading: ''
				}
			]
		};
		await doc(
			'd1',
			'2026-11-01',
			'Traditional',
			order([{ heading: 'HYMN', title: 'Amber Hills', kind: 'song' }])
		);
		const { orderSource } = await import('./licensing');
		const s = await songSuggestions(db, '2026-10-01', '2026-12-31', [orderSource, fake]);
		expect(s.map((x) => x.title).sort()).toEqual(['Amber Hills', 'Delta Bridge']);
	});
});

describe('licences', () => {
	const lic = {
		name: 'Placeholder streaming licence',
		covers: 'Streaming songs',
		renewsOn: '2026-12-20',
		keptBy: 'Media head',
		link: 'https://example.org/licence'
	};

	it('refuses prices, account numbers, logins, keys and tokens in a link', () => {
		for (const bad of [
			'costs $120 a year',
			'login is team',
			'account number 123',
			'api key abc',
			'120 dollars'
		]) {
			expect(looksPrivate(bad)).toBe(true);
			expect(cleanLicenceInput({ ...lic, covers: bad }).ok).toBe(false);
		}
		expect(looksPrivate('Streaming and recording of songs')).toBe(false);
		expect(cleanLicenceInput({ ...lic, link: 'http://example.org' }).ok).toBe(false);
		expect(cleanLicenceInput({ ...lic, link: 'https://example.org/p?token=abc' }).ok).toBe(false);
		expect(cleanLicenceInput({ ...lic, link: 'https://user:pw@example.org' }).ok).toBe(false);
		expect(cleanLicenceInput({ ...lic, renewsOn: '2026-13-40' }).ok).toBe(false);
		expect(cleanLicenceInput({ ...lic, renewsOn: '', link: '' }).ok).toBe(true);
	});

	it('works out the renewal state and words', () => {
		expect(daysUntil('2026-12-20', '2026-12-04')).toBe(16);
		expect(renewalState('2026-12-20', '2026-12-04')).toBe('soon');
		expect(renewalState('2027-03-01', '2026-12-04')).toBe('later');
		expect(renewalState('2026-12-01', '2026-12-04')).toBe('lapsed');
		expect(renewalState('', '2026-12-04')).toBe('undated');
		expect(renewalState('2027-01-03', '2026-12-04')).toBe('soon'); // exactly 30 days
		expect(renewalState('2027-01-04', '2026-12-04')).toBe('later');
		expect(renewalWords('2026-12-05', '2026-12-04')).toBe('Renews tomorrow');
		expect(renewalWords('2026-12-04', '2026-12-04')).toBe('Renews today');
	});

	it('adds, changes, archives and brings back; due list skips the archived and undated', async () => {
		const a = await createLicence(db, 'Pat', lic);
		const b = await createLicence(db, 'Pat', { ...lic, name: 'Fonts', renewsOn: '2027-06-01' });
		const c = await createLicence(db, 'Pat', { ...lic, name: 'Undated thing', renewsOn: '' });
		if (!a.ok || !b.ok || !c.ok) throw new Error('no');
		expect((await licencesDue(db, '2026-12-04')).map((l) => l.name)).toEqual([
			'Placeholder streaming licence'
		]);
		expect((await updateLicence(db, 'Pat', a.id, { ...lic, renewsOn: '2027-12-20' })).ok).toBe(
			true
		);
		expect(await licencesDue(db, '2026-12-04')).toEqual([]);
		expect((await updateLicence(db, 'Pat', 'nope', lic)).ok).toBe(false);
		expect(await setLicenceArchived(db, 'Pat', a.id, true)).toBe(true);
		expect((await listLicences(db)).map((l) => l.name)).toEqual(['Fonts', 'Undated thing']);
		expect(await listLicences(db, { archived: true })).toHaveLength(1);
		expect(await setLicenceArchived(db, 'Pat', a.id, false)).toBe(true);
		const { results } = await db.prepare('SELECT detail FROM audit').all<{ detail: string }>();
		for (const r of results) expect(r.detail).not.toMatch(/Placeholder|Fonts/);
	});

	it('lists what is due soonest first and skips the undated', () => {
		const list = [
			{ id: '1', name: 'B', covers: '', renewsOn: '', keptBy: '', link: '', archivedAt: null },
			{
				id: '2',
				name: 'A',
				covers: '',
				renewsOn: '2027-01-01',
				keptBy: '',
				link: '',
				archivedAt: null
			},
			{
				id: '3',
				name: 'C',
				covers: '',
				renewsOn: '2026-12-10',
				keptBy: '',
				link: '',
				archivedAt: null
			}
		];
		expect(dueLicences(list, '2026-12-04').map((l) => l.id)).toEqual(['3', '2']); // soonest first; the undated one never
	});
});

describe('Needs you', () => {
	const quiet = {
		cant: [],
		asked: 0,
		offers: [],
		weeks: [],
		enquiries: 0,
		signOffs: [],
		sync: 'ok' as const
	};
	const rows = (licences: { name: string; days: number }[]) =>
		adminQueue({ ...quiet, licences }).find((r) => r.key === 'licences');

	it('has one calm row, and none when nothing is due', () => {
		expect(rows([])).toBeUndefined();
		const one = rows([{ name: 'Placeholder licence', days: 12 }]);
		expect(one).toMatchObject({
			title: 'Placeholder licence renews in 12 days',
			href: '/admin/licences',
			kind: 'Licence',
			when: 'later'
		});
		expect(rows([{ name: 'Placeholder licence', days: -3 }])?.title).toBe(
			'Placeholder licence is past its renewal date'
		);
		expect(rows([{ name: 'Placeholder licence', days: 0 }])?.title).toBe(
			'Placeholder licence renews today'
		);
		const many = rows([
			{ name: 'A', days: 20 },
			{ name: 'B', days: 5 }
		]);
		expect(many?.title).toBe('2 licences are due for renewal');
		expect(many?.detail).toContain('Starting with B');
	});

	it('passes through queueInputFrom', () => {
		const input = queueInputFrom(
			{
				confirmCard: { date: '2026-12-06', cant: [] },
				weeks: [],
				offers: [],
				signOffs: [],
				licences: [{ name: 'Placeholder licence', days: 3 }]
			},
			{ enquiries: 0, day: (d) => d, sync: 'ok' }
		);
		expect(adminQueue(input).some((r) => r.key === 'licences')).toBe(true);
	});
});
