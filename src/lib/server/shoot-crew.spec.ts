// A leader puts someone on a shoot or takes them off, what helps them shoot it, and the list in the
// day-before email, over the real migrations (node:sqlite). Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { Person } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { shootListBlocks, shotSections } from './member-blocks';
import { askForShoot, openAsksFor } from './shoot-asks';
import { shootLearning } from './shoot-learning';
import { shootPeople } from './shoot-people';
import { createShoot, getShoot, putOnShoot, unclaimShoot } from './shoots';

const TODAY = '2026-12-11';
const NOW = new Date('2026-12-11T15:00:00Z');
const TEAM = ['Casey Example', 'Taylor Example', 'guest:abc'];
let db: ReturnType<typeof memoryD1>;

async function shoot(over: Record<string, unknown> = {}) {
	const r = await createShoot(
		db,
		{
			title: 'Harvest supper',
			date: '2026-12-19',
			start: '16:00',
			place: 'Fellowship Hall',
			kind: 'both',
			needs: 1,
			brief: 'Wide of the room',
			...over
		},
		'Pat Leader'
	);
	if (!r.ok) throw new Error(r.problem);
	return r.shoot;
}
const on = (id: string, who: string, job = 'photo') =>
	putOnShoot(db, id, who, job, TEAM, 'Pat Leader', TODAY, NOW);

beforeEach(() => {
	db = memoryD1();
});

describe('a leader puts someone on', () => {
	it('gives them the spot, and a full shoot grows by one', async () => {
		const s = await shoot();
		expect((await on(s.id, 'Casey Example')).ok).toBe(true);
		expect((await on(s.id, 'Taylor Example', 'video')).ok).toBe(true);
		const now = (await getShoot(db, s.id))!;
		expect(now.needs).toBe(2);
		expect(now.claims.map((c) => [c.person, c.job]).sort()).toEqual([
			['Casey Example', 'photo'],
			['Taylor Example', 'video']
		]);
	});

	it('keeps the number asked for while there is room', async () => {
		const s = await shoot({ needs: 4 });
		await on(s.id, 'Casey Example');
		expect((await getShoot(db, s.id))!.needs).toBe(4);
	});

	it('only someone on the list, once, with a job, on a shoot still to come', async () => {
		const s = await shoot();
		expect(await on(s.id, 'Someone Else')).toEqual({ ok: false, reason: 'person' });
		expect(await on(s.id, 'Casey Example', '')).toEqual({ ok: false, reason: 'job' });
		await on(s.id, 'Casey Example');
		expect(await on(s.id, 'Casey Example')).toEqual({ ok: false, reason: 'holds' });
		const late = await putOnShoot(db, s.id, TEAM[1], 'photo', TEAM, 'Pat', '2026-12-20', NOW);
		expect(late).toEqual({ ok: false, reason: 'past' });
	});

	it('closes an ask still waiting for them', async () => {
		const s = await shoot();
		await askForShoot(db, s.id, 'Casey Example', 'photo', TEAM, 'Pat Leader', TODAY, NOW);
		await on(s.id, 'Casey Example');
		expect(await openAsksFor(db, 'Casey Example', TODAY, NOW)).toEqual([]);
	});

	it('takes them off again and says which leader did', async () => {
		const s = await shoot();
		await on(s.id, 'Casey Example');
		expect(await unclaimShoot(db, s.id, 'Casey Example', NOW, 'Pat Leader')).toBe(true);
		expect((await getShoot(db, s.id))!.claims).toEqual([]);
		const row = await db
			.prepare(`SELECT who FROM audit WHERE action = 'shoot.unclaim'`)
			.first<{ who: string }>();
		expect(row!.who).toBe('Pat Leader');
	});
});

describe('who may be put on', () => {
	const person = (over: Partial<Person>) =>
		({
			rota: '',
			email: '',
			status: 'Not on rota',
			creativeRota: false,
			bandRota: false,
			...over
		}) as Person;
	it('is the Creative team, each under the key their own sign-in gives', async () => {
		const member = (kind: string, subject: string, team = 'creative') =>
			db
				.prepare(
					`INSERT INTO team_members (subject, kind, team, level, source, granted_by, granted_at, name)
					 VALUES (?, ?, ?, 'member', 'grant', 'Pat', '2026-12-01', 'Robin Example')`
				)
				.bind(subject, kind, team)
				.run();
		const user = (id: string, email: string) =>
			db
				.prepare(
					`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
					 VALUES (?, 'x', ?, 1, '2026-12-01', '2026-12-01')`
				)
				.bind(id, email)
				.run();
		await member('rota', 'lee');
		await member('rota', 'ash');
		await member('email', 'robin@example.org');
		await member('email', 'never@example.org');
		await member('email', 'singer@example.org', 'worship');
		await user('u1', 'robin@example.org');
		await user('u2', 'lee@example.org');
		await user('u3', 'singer@example.org');
		const list = await shootPeople(
			db,
			[
				person({ rota: 'Casey', email: 'casey@example.org', creativeRota: true }),
				person({ rota: 'Lee', email: 'lee@example.org' }),
				person({ rota: 'Ash', email: 'ash@example.org' }),
				person({ rota: 'Morgan', email: 'morgan@example.org', status: 'On rota' })
			],
			'ash@example.org'
		);
		expect(list).toEqual([
			{ key: 'Ash', name: 'Ash' },
			{ key: 'Casey', name: 'Casey' },
			{ key: 'guest:u2', name: 'Lee' },
			{ key: 'guest:u1', name: 'Robin' }
		]);
	});
});

describe('what helps them shoot it', () => {
	const ask = (person: string) =>
		shootLearning(db, { shoot: 's1', job: 'photo', situations: ['candlelight'], person });

	it('gives the cheat sheet and only Academy pages that are published', async () => {
		await db
			.prepare(`UPDATE wiki_pages SET unpublished = 1 WHERE slug = 'creative/low-light-basics'`)
			.run();
		const l = await ask('Casey Example');
		expect(l.sheets[0]).toMatchObject({
			title: 'Photo cheat sheet',
			href: '/my/shoots/card/photo?shoot=s1'
		});
		expect(l.sheets[0].note).toContain('candlelight');
		expect(l.guides.map((g) => g.href)).not.toContain('/wiki/creative/low-light-basics');
		expect(l.guides.map((g) => g.href)).toContain('/my/learn/practice/dim-room');
	});

	it('leaves practice out for someone off the rota, who may not open it', async () => {
		expect((await ask('guest:abc')).guides.some((g) => g.href.includes('/practice/'))).toBe(false);
	});
});

describe('the list in the day-before email', () => {
	const BRIEF =
		'Before 4pm:\n! Photo: the room & candles (hold still. Use: invites)\nVideo: the carol\n\nAfter:\nboth singing';

	it('is the shots for their job, under the headings as written', () => {
		expect(shotSections(BRIEF, 'photo')).toEqual([
			{
				heading: 'Before 4pm',
				shots: [{ text: 'The room & candles', note: 'Hold still. Use: invites', must: true }]
			},
			{ heading: 'After', shots: [{ text: 'Both singing', note: '', must: false }] }
		]);
	});

	it('escapes the words, has a plain text copy, and leaves out what is not there', () => {
		const blocks = (brief: string) =>
			shootListBlocks({
				origin: 'https://hub.example',
				id: 's1',
				job: 'photo',
				card: { date: '2026-12-24', start: '16:00', title: 'Candlelight', place: 'Sanctuary' },
				end: null,
				uploadBy: null,
				brief,
				settings: [{ set: 'Shutter', to: '1/250' }],
				tricky: [{ label: 'Candlelight', settings: [{ set: 'Shutter', to: '1/125' }] }],
				learning: { sheets: [], guides: [] }
			});
		const html = blocks(BRIEF)
			.map((b) => b.html)
			.join('');
		const text = blocks(BRIEF)
			.map((b) => b.text)
			.join('\n');
		expect(html).toContain('The room &amp; candles');
		expect(text).toContain('[ ] The room & candles (must have)\n    Hold still. Use: invites');
		expect(text).toContain('Arrive by 3:45');
		// The everyday settings are wrong by candlelight, so the shoot's own tricky parts follow.
		expect(text).toMatch(/Candlelight.*Shutter: 1\/125/);
		expect(text).not.toContain('Finishes');
		expect(
			blocks('')
				.map((b) => b.text)
				.join('\n')
		).not.toContain('YOUR SHOT LIST');
	});
});
