// Jobs that pass between two people (docs/flow-audit/PLAN.md package 7), over the real migrations
// (node:sqlite): "Ask someone" on a shoot, a media request given to someone, "Accept it" keeping
// the sheet's choices, Approve with open comments, the series art line and the News team chips.
// Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { claimShoot, createShoot, getShoot } from './shoots';
import {
	answerShootAsk,
	askAnswersFor,
	askForShoot,
	askWords,
	asksForShoots,
	openAsksFor,
	withdrawShootAsk
} from './shoot-asks';
import { assignRequest, givenFor, listGivenTo, moveRequest, sendRequest } from './media-requests';
import { stepFields } from '#lib/media-requests.js';
import { approvePrompt } from '#lib/video-review.js';
import { artWords } from '#lib/prep.js';
import { teamsWithPosts } from '#lib/news-view.js';
import { creativeRows, type CreativeFacts } from '#lib/home/creative.js';
import { actionRequest, noWords, yesWords } from '#lib/components/notices/send.js';

const TODAY = '2026-12-11';
const NOW = new Date('2026-12-11T15:00:00Z');
const TEAM = ['Casey Example', 'Taylor Example', 'Sam Example'];
let db: ReturnType<typeof memoryD1>;

async function shoot(over: Record<string, unknown> = {}) {
	const r = await createShoot(
		db,
		{
			title: 'Harvest supper',
			date: '2026-12-19',
			start: '16:00',
			place: 'Fellowship Hall',
			kind: 'photo',
			needs: 1,
			brief: 'Wide of the room',
			...over
		},
		'Pat Leader'
	);
	if (!r.ok) throw new Error(r.problem);
	return r.shoot;
}

beforeEach(() => {
	db = memoryD1();
});

describe('Ask someone on a shoot', () => {
	it('a leader asks a Creative person; a yes takes the spot through the claim', async () => {
		const s = await shoot();
		const a = await askForShoot(db, s.id, 'Casey Example', null, TEAM, 'Pat Leader', TODAY, NOW);
		expect(a.ok).toBe(true);
		const mine = await openAsksFor(db, 'Casey Example', TODAY, NOW);
		expect(mine.map((x) => [x.title, x.job])).toEqual([['Harvest supper', 'photo']]);
		const id = a.ok ? a.id : '';
		const r = await answerShootAsk(db, id, 'Casey Example', true, TODAY, NOW);
		expect(r).toEqual({ ok: true, status: 'yes' });
		expect((await getShoot(db, s.id))!.claims.map((c) => c.person)).toEqual(['Casey Example']);
		// The leader who asked hears it, first name only.
		const news = await askAnswersFor(db, 'Pat Leader', '2026-12-01', NOW);
		expect(news.map(askWords)).toEqual(['Casey said yes']);
		expect(await openAsksFor(db, 'Casey Example', TODAY, NOW)).toEqual([]);
	});

	it('only someone from the Creative list, never a holder, one open ask per person', async () => {
		const s = await shoot({ needs: 2 });
		expect(await askForShoot(db, s.id, 'Jordan Other', null, TEAM, 'Pat', TODAY, NOW)).toEqual({
			ok: false,
			reason: 'person'
		});
		await claimShoot(db, s.id, 'Taylor Example', null, TODAY, NOW);
		expect(await askForShoot(db, s.id, 'Taylor Example', null, TEAM, 'Pat', TODAY, NOW)).toEqual({
			ok: false,
			reason: 'holds'
		});
		expect((await askForShoot(db, s.id, 'Casey Example', null, TEAM, 'Pat', TODAY, NOW)).ok).toBe(
			true
		);
		// A second leader at the same moment is refused by the one-open-ask index.
		expect(await askForShoot(db, s.id, 'Casey Example', null, TEAM, 'Lee', TODAY, NOW)).toEqual({
			ok: false,
			reason: 'asked'
		});
	});

	it('a "both" shoot needs the job; a full or past shoot cannot be asked about', async () => {
		const both = await shoot({ kind: 'both' });
		expect(await askForShoot(db, both.id, 'Casey Example', null, TEAM, 'Pat', TODAY, NOW)).toEqual({
			ok: false,
			reason: 'job'
		});
		expect(
			(await askForShoot(db, both.id, 'Casey Example', 'video', TEAM, 'Pat', TODAY, NOW)).ok
		).toBe(true);
		const full = await shoot();
		await claimShoot(db, full.id, 'Sam Example', null, TODAY, NOW);
		expect(await askForShoot(db, full.id, 'Casey Example', null, TEAM, 'Pat', TODAY, NOW)).toEqual({
			ok: false,
			reason: 'full'
		});
		const past = await shoot({ date: '2026-12-01' });
		expect(await askForShoot(db, past.id, 'Casey Example', null, TEAM, 'Pat', TODAY, NOW)).toEqual({
			ok: false,
			reason: 'past'
		});
	});

	it('a yes after the spot filled closes as taken and overwrites nothing', async () => {
		const s = await shoot();
		const a = await askForShoot(db, s.id, 'Casey Example', null, TEAM, 'Pat', TODAY, NOW);
		await claimShoot(db, s.id, 'Sam Example', null, TODAY, NOW);
		const r = await answerShootAsk(db, a.ok ? a.id : '', 'Casey Example', true, TODAY, NOW);
		expect(r).toEqual({ ok: false, reason: 'taken' });
		expect((await getShoot(db, s.id))!.claims.map((c) => c.person)).toEqual(['Sam Example']);
		expect((await askAnswersFor(db, 'Pat', '2026-12-01', NOW)).map(askWords)).toEqual([
			'Casey said yes, but it was full'
		]);
	});

	it('a no tells the leader; a double tap writes once; only the person asked can answer', async () => {
		const s = await shoot();
		const a = await askForShoot(db, s.id, 'Casey Example', null, TEAM, 'Pat', TODAY, NOW);
		const id = a.ok ? a.id : '';
		expect(await answerShootAsk(db, id, 'Sam Example', true, TODAY, NOW)).toEqual({
			ok: false,
			reason: 'missing'
		});
		expect(await answerShootAsk(db, id, 'Casey Example', false, TODAY, NOW)).toEqual({
			ok: true,
			status: 'no'
		});
		expect(await answerShootAsk(db, id, 'Casey Example', true, TODAY, NOW)).toEqual({
			ok: false,
			reason: 'missing'
		});
		expect((await getShoot(db, s.id))!.claims).toEqual([]);
		expect((await askAnswersFor(db, 'Pat', '2026-12-01', NOW)).map(askWords)).toEqual([
			'Casey said no'
		]);
		// Asked again after a no: allowed (the old ask is closed).
		expect((await askForShoot(db, s.id, 'Casey Example', null, TEAM, 'Pat', TODAY, NOW)).ok).toBe(
			true
		);
	});

	it('no answer in 48 hours expires and tells the leader; a taken-back ask says nothing', async () => {
		const s = await shoot({ needs: 2 });
		await askForShoot(db, s.id, 'Casey Example', null, TEAM, 'Pat', TODAY, NOW);
		const b = await askForShoot(db, s.id, 'Taylor Example', null, TEAM, 'Pat', TODAY, NOW);
		expect(await withdrawShootAsk(db, b.ok ? b.id : '', 'Pat', NOW)).toBe(true);
		const later = new Date(NOW.getTime() + 49 * 3600_000);
		expect(await openAsksFor(db, 'Casey Example', TODAY, later)).toEqual([]);
		expect((await askAnswersFor(db, 'Pat', '2026-12-01', later)).map(askWords)).toEqual([
			'Casey did not answer'
		]);
		const onBoard = (await asksForShoots(db, [s.id], later)).get(s.id) ?? [];
		expect(onBoard.map(askWords)).toEqual(['Casey did not answer']);
	});

	it('the For you buttons post to the Shoots page answer with Yes, I can and No', () => {
		const a = { type: 'shoot-ask' as const, askId: 'a1' };
		expect(actionRequest(a, 'no')).toEqual({
			url: '/my/shoots?/answerAsk',
			fields: { ask: 'a1', answer: 'no' }
		});
		expect([yesWords(a), noWords(a)]).toEqual(['Yes, I can', 'No']);
	});
});

describe('A request given to someone', () => {
	const bucket = { put: async () => ({}) } as unknown as R2Bucket;
	async function request() {
		const r = await sendRequest(db, bucket, { kind: 'graphic', title: 'Youth night poster' }, [], {
			key: 'Jess Example',
			name: 'Jess Example'
		});
		if (!r.ok) throw new Error(r.problem);
		return r.request.id;
	}

	it('giving it lists it under Given to me and makes one For you item', async () => {
		const id = await request();
		await assignRequest(db, id, 'Casey Example', TEAM, 'Pat', NOW);
		expect((await listGivenTo(db, 'Casey Example')).map((r) => r.title)).toEqual([
			'Youth night poster'
		]);
		expect(await listGivenTo(db, 'Sam Example')).toEqual([]);
		const items = await givenFor(db, 'Casey Example', '2026-12-01');
		expect(items).toEqual([{ id, title: 'Youth night poster', at: NOW.toISOString() }]);
	});

	it('a Save that keeps the same person does not tell them again; a new person is told', async () => {
		const id = await request();
		await assignRequest(db, id, 'Casey Example', TEAM, 'Pat', NOW);
		const later = new Date(NOW.getTime() + 3600_000);
		await assignRequest(db, id, 'Casey Example', TEAM, 'Pat', later);
		expect((await givenFor(db, 'Casey Example', '2026-12-01'))[0].at).toBe(NOW.toISOString());
		await assignRequest(db, id, 'Taylor Example', TEAM, 'Pat', later);
		expect(await givenFor(db, 'Casey Example', '2026-12-01')).toEqual([]);
		expect((await givenFor(db, 'Taylor Example', '2026-12-01'))[0].at).toBe(later.toISOString());
	});

	it('a delivered request drops out of For you but stays in the list', async () => {
		const id = await request();
		await assignRequest(db, id, 'Casey Example', TEAM, 'Pat', NOW);
		await moveRequest(db, id, 'delivered', 'Pat');
		expect(await givenFor(db, 'Casey Example', '2026-12-01')).toEqual([]);
		expect((await listGivenTo(db, 'Casey Example')).length).toBe(1);
	});
});

describe('"Accept it" keeps the sheet', () => {
	const card = { id: 'r1', answer: '', assigneeKey: '' };
	it('a plain step is a move', () => {
		expect(stepFields(card, { assignee: '', answer: ' ' }, 'accepted')).toEqual({
			action: '?/move',
			fields: { id: 'r1', stage: 'accepted' }
		});
	});
	it('a person or note picked in the sheet goes with the step', () => {
		expect(stepFields(card, { assignee: 'k-casey', answer: '' }, 'accepted')).toEqual({
			action: '?/update',
			fields: { id: 'r1', stage: 'accepted', assignee: 'k-casey', answer: '' }
		});
		expect(stepFields(card, { assignee: '', answer: 'In the drive' }, 'delivered').action).toBe(
			'?/update'
		);
	});
});

describe('the smaller pieces', () => {
	it('Approve with open comments asks once, in counts', () => {
		expect(approvePrompt(0)).toBeNull();
		expect(approvePrompt(1)?.title).toBe('1 comment still open: approve anyway?');
		expect(approvePrompt(3)?.title).toBe('3 comments still open: approve anyway?');
	});

	it('the art line for Creative people', () => {
		expect(artWords({ artDue: '2026-12-21', artStatus: 'in-progress' }, TODAY)).toBe(
			'Art: In progress, due Mon, Dec 21'
		);
		expect(artWords({ artDue: '2026-12-01', artStatus: 'not-started' }, TODAY)).toBe(
			'Art: Not started, was due Tue, Dec 1'
		);
		expect(artWords({ artDue: '', artStatus: 'not-started' }, TODAY)).toBe('Art: Not started');
		expect(artWords({ artDue: '2026-12-21', artStatus: 'done' }, TODAY)).toBe('');
	});

	it('News keeps the reader team chip before that team has a post', () => {
		const av = [{ audience: 'all' as const }];
		expect(teamsWithPosts(av)).toEqual([]);
		expect(teamsWithPosts(av, ['creative'])).toEqual(['creative']);
	});

	it('the Creative home leads with what waits on the person', () => {
		const f: CreativeFacts = {
			shoots: 2,
			posts: 0,
			reviews: 0,
			kit: [],
			given: 1,
			asks: 2,
			cards: [],
			date: '',
			may: { shoots: true, social: true }
		};
		const rows = creativeRows(f, true);
		expect(rows.map((r) => r.key)).toEqual(['asks', 'given', 'shoots']);
		expect(rows[0].title).toBe('2 shoot asks to answer');
		expect(rows[1]).toMatchObject({ title: '1 request given to you', href: '/my/requests#given' });
	});
});
