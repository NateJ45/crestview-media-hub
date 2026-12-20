// "I'll be there": the confirm rules, the one isConfirmed rule, and the per-slot status,
// over the real migrations (node:sqlite) and the fixture rota (placeholder names).
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Service, Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { loadMySundays, loadThisSunday } from './team-sundays';
import {
	confirm,
	confirmationsFor,
	dayConfirmation,
	freedSlots,
	heldSlots,
	isConfirmed,
	selfFreed,
	slotStates,
	swapDateMatches,
	swapEntries,
	unconfirm
} from './confirmations';

const TODAY = '2026-11-21';
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

const row = (slots: Partial<Service['slots']>, over: Partial<Service> = {}): Service => ({
	id: '2026-12-20',
	date: '2026-12-20',
	special: false,
	note: '',
	slots: {
		tradStream: '',
		tradSound: '',
		tradPro: '',
		tradCamera: '—',
		contSound: '',
		contPro: '',
		...slots
	},
	away: [],
	standby: '',
	learning: '',
	...over
});

describe('isConfirmed', () => {
	const svc = row({ tradSound: 'Sam', contPro: 'Sam' });
	it('counts only while the stored slots equal the jobs held now', () => {
		expect(heldSlots(svc, 'Sam')).toBe('contPro,tradSound');
		expect(isConfirmed(svc, 'Sam', { slots: 'contPro,tradSound' })).toBe(true);
		// A coordinator moved Sam to a different job: not yet again.
		expect(isConfirmed(row({ tradCamera: 'Sam' }), 'Sam', { slots: 'contPro,tradSound' })).toBe(
			false
		);
		// Gained a second job after saying yes for one.
		expect(isConfirmed(svc, 'Sam', { slots: 'tradSound' })).toBe(false);
	});
	it('is false with no row, no jobs or no name', () => {
		expect(isConfirmed(svc, 'Sam', null)).toBe(false);
		expect(isConfirmed(svc, 'Pat', { slots: '' })).toBe(false);
		expect(isConfirmed(svc, '', { slots: '' })).toBe(false);
	});
});

describe('confirm and unconfirm', () => {
	it('stores the held slots, audits it, and replaces on a second yes', async () => {
		expect(await confirm(db, 'Pat', '2026-11-22', TODAY, 'app')).toMatchObject({ ok: true });
		let rows = await confirmationsFor(db, ['2026-11-22']);
		expect(rows).toMatchObject([{ person: 'Pat', slots: 'tradSound', via: 'app' }]);
		await confirm(db, 'Pat', '2026-11-22', TODAY, 'link');
		rows = await confirmationsFor(db, ['2026-11-22']);
		expect(rows).toHaveLength(1);
		expect(rows[0].via).toBe('link');
		const a = db.raw.prepare(`SELECT who, action FROM audit ORDER BY id`).all();
		expect(a).toEqual([
			{ who: 'Pat', action: 'confirm' },
			{ who: 'Pat', action: 'confirm' }
		]);
	});

	it('refuses an unknown row, a past row, no job, and an away day', async () => {
		expect(await confirm(db, 'Pat', 'nope', TODAY)).toMatchObject({ ok: false });
		expect(await confirm(db, 'Pat', '2026-11-22', '2026-11-23')).toMatchObject({
			ok: false,
			message: 'That service has already happened.'
		});
		// Pat holds nothing on Nov 29.
		expect(await confirm(db, 'Pat', '2026-11-29', TODAY)).toMatchObject({ ok: false });
		// Sam is away on Dec 6 (and is not on a job there either).
		expect(await confirm(db, 'Sam', '2026-12-06', TODAY)).toMatchObject({ ok: false });
		expect(await confirmationsFor(db, ['2026-11-22', '2026-11-29', '2026-12-06'])).toEqual([]);
	});

	it('refuses someone away even if they also hold a job on the row', async () => {
		db.raw.prepare(`UPDATE services SET trad_sound = 'Sam' WHERE id = '2026-12-06'`).run();
		expect(await confirm(db, 'Sam', '2026-12-06', TODAY)).toMatchObject({
			ok: false,
			message: expect.stringContaining('away')
		});
	});

	it('unconfirm removes it, audits it, and is harmless when there is nothing', async () => {
		await confirm(db, 'Pat', '2026-11-22', TODAY);
		expect(await unconfirm(db, 'Pat', '2026-11-22')).toMatchObject({ ok: true });
		expect(await confirmationsFor(db, ['2026-11-22'])).toEqual([]);
		expect(await unconfirm(db, 'Pat', '2026-11-22')).toMatchObject({ ok: true });
		const actions = db.raw.prepare(`SELECT action FROM audit ORDER BY id`).all();
		expect(actions.map((x) => x.action)).toEqual(['confirm', 'unconfirm', 'unconfirm']);
	});

	it('survives a sync (app-owned)', async () => {
		await confirm(db, 'Pat', '2026-11-22', TODAY);
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
		expect(await confirmationsFor(db, ['2026-11-22'])).toHaveLength(1);
	});
});

describe('swap log matching', () => {
	it('reads dates as ISO, ISO stamps or the Sheet words', () => {
		expect(swapDateMatches('2026-12-20', '2026-12-20')).toBe(true);
		expect(swapDateMatches('2026-12-20T05:00:00.000Z', '2026-12-20')).toBe(true);
		expect(swapDateMatches('Sunday, December 20', '2026-12-20')).toBe(true);
		expect(swapDateMatches('Dec 20', '2026-12-20')).toBe(true);
		expect(swapDateMatches('Dec 21', '2026-12-20')).toBe(false);
		expect(swapDateMatches('', '2026-12-20')).toBe(false);
	});

	it('maps freed text to slots, and a bare count or noise to nothing', () => {
		expect(freedSlots('Contemporary Sound')).toEqual(['contSound']);
		expect(freedSlots('Traditional Camera, Contemporary ProPresenter')).toEqual([
			'tradCamera',
			'contPro'
		]);
		expect(freedSlots('Traditional ProPresenter and Traditional Stream').sort()).toEqual([
			'tradPro',
			'tradStream'
		]);
		expect(freedSlots('Sound')).toEqual(['tradSound', 'contSound']);
		expect(freedSlots('2')).toEqual([]);
		expect(freedSlots('')).toEqual([]);
		expect(freedSlots('something else')).toEqual([]);
	});
});

describe('slotStates', () => {
	const svc = row({ tradStream: 'Pat', tradSound: 'Jordan', contSound: '', contPro: '' });
	const swaps = [
		{ name: 'Sam', date: '2026-12-20', freed: 'Contemporary Sound', note: '' },
		{ name: 'Lee', date: '2026-12-27', freed: 'Contemporary ProPresenter', note: '' }
	];
	const conf = [{ person: 'Pat', serviceId: '2026-12-20', slots: 'tradStream' }];

	it('says confirmed, not yet, and who cannot make an open slot', () => {
		const st = slotStates(svc, conf, swaps);
		expect(st.tradStream).toEqual({ status: 'confirmed', who: 'Pat' });
		expect(st.tradSound).toEqual({ status: 'not-yet', who: 'Jordan' });
		expect(st.contSound).toEqual({ status: 'cant', who: 'Sam' });
	});

	it('leaves an open slot with no matching swap as plain needed', () => {
		expect(slotStates(svc, conf, swaps).contPro).toBeUndefined();
		// The swap is for another date.
		expect(slotStates(svc, conf, [{ ...swaps[0], date: '2026-12-13' }]).contSound).toBeUndefined();
		// freed is a count the matcher cannot place.
		expect(slotStates(svc, conf, [{ ...swaps[0], freed: '1' }]).contSound).toBeUndefined();
	});

	it('skips not-needed slots and ignores a stale yes after a move', () => {
		expect(slotStates(svc, conf, swaps).tradCamera).toBeUndefined();
		const moved = row({ tradStream: 'Jordan', tradSound: 'Pat' });
		expect(slotStates(moved, conf, []).tradSound).toEqual({ status: 'not-yet', who: 'Pat' });
	});

	it('does not show someone who cannot make it once the slot is filled again', () => {
		const filled = row({ contSound: 'Taylor' });
		expect(slotStates(filled, [], swaps).contSound).toEqual({ status: 'not-yet', who: 'Taylor' });
	});
});

describe('what the live Sheet sends', () => {
	// Live, the Swap Log's "Slots freed" is a count; the Change Log names the job for the app.
	const svc = row({ tradStream: 'Pat', contSound: '', contPro: '' }, { away: ['Sam'] });

	it('reads the job from a Change Log row where someone freed their own job', () => {
		const own = selfFreed([
			{ date: '2026-12-20', job: 'Contemporary Sound', was: 'Sam', now: '', by: 'Sam (app)' },
			// A coordinator emptying a cell is not "can't make it".
			{ date: '2026-12-20', job: 'Contemporary ProPresenter', was: 'Lee', now: '', by: 'Jo (app)' },
			// A swap to someone else is not either.
			{ date: '2026-12-20', job: 'Traditional Stream', was: 'Pat', now: 'Kit', by: 'Pat (app)' }
		]);
		expect(own).toEqual([
			{ submitted: undefined, name: 'Sam', date: '2026-12-20', freed: 'Contemporary Sound' }
		]);
		const st = slotStates(svc, [], own);
		expect(st.contSound).toEqual({ status: 'cant', who: 'Sam' });
		expect(st.contPro).toBeUndefined();
	});

	it('gives the open jobs to the one person who is away and in the Swap Log', () => {
		const st = slotStates(svc, [], [{ name: 'Sam', date: '2026-12-20', freed: '1' }]);
		expect(st.contSound).toEqual({ status: 'cant', who: 'Sam' });
		expect(st.contPro).toEqual({ status: 'cant', who: 'Sam' });
	});

	it('does not guess when two people are away, or when they are not marked away', () => {
		const two = row({ contSound: '', contPro: '' }, { away: ['Sam', 'Lee'] });
		const swaps = [
			{ name: 'Sam', date: '2026-12-20', freed: '1' },
			{ name: 'Lee', date: '2026-12-20', freed: '1' }
		];
		expect(slotStates(two, [], swaps)).toEqual({});
		const back = row({ contSound: '' });
		expect(slotStates(back, [], [swaps[0]])).toEqual({});
	});
});

describe('dayConfirmation', () => {
	it('groups people once each with their jobs, plus who cannot make it', () => {
		const svc = row({ tradStream: 'Pat', tradSound: 'Pat', contSound: '', contPro: 'Lee' });
		const conf = [{ person: 'Pat', serviceId: svc.id, slots: 'tradSound,tradStream' }];
		const swaps = [{ name: 'Sam', date: svc.date, freed: 'Contemporary Sound' }];
		const d = dayConfirmation([svc], conf, swaps);
		expect(d.confirmed).toEqual([{ person: 'Pat', slots: ['tradStream', 'tradSound'] }]);
		expect(d.notYet).toEqual([{ person: 'Lee', slots: ['contPro'] }]);
		expect(d.cant).toEqual([{ person: 'Sam', slot: 'contSound' }]);
	});
});

describe('on the team pages', () => {
	it('puts confirmed on the card and on the team members', async () => {
		await confirm(db, 'Pat', '2026-11-22', TODAY);
		const mine = await loadMySundays(db, 'Pat', TODAY);
		expect(mine.next).toMatchObject({ id: '2026-11-22', confirmed: true });
		const other = await loadMySundays(db, 'Morgan', TODAY);
		expect(other.next?.confirmed).toBe(false);
		const team = await loadThisSunday(db, 'Morgan', TODAY);
		const pat = team.rows[0].groups.flatMap((g) => g.members).find((m) => m.name === 'Pat');
		expect(pat?.confirmed).toBe(true);
	});

	it('stops counting after a leader moves them', async () => {
		await confirm(db, 'Pat', '2026-11-22', TODAY);
		db.raw
			.prepare(`UPDATE services SET trad_sound = '', trad_camera = 'Pat' WHERE id = '2026-11-22'`)
			.run();
		const mine = await loadMySundays(db, 'Pat', TODAY);
		expect(mine.next?.confirmed).toBe(false);
	});
});

describe('swapEntries', () => {
	it('reads both logs at once, each newest first and to its own limit', async () => {
		const add = (kind: string, pos: number, data: object) =>
			db.raw
				.prepare('INSERT INTO logs (kind, pos, data) VALUES (?, ?, ?)')
				.run(kind, pos, JSON.stringify(data));
		db.raw.prepare("DELETE FROM logs WHERE kind IN ('swaps', 'changes')").run();
		for (const pos of [0, 1, 2]) add('swaps', pos, { name: `Swap ${pos}` });
		// Sam freed their own job (folded in); Pat changed someone else's (left out).
		add('changes', 1, {
			when: 'b',
			was: 'Sam',
			now: '',
			by: 'Sam (app)',
			job: 'Camera',
			date: 'd'
		});
		add('changes', 0, { when: 'a', was: 'Jordan', now: '', by: 'Pat', job: 'Sound', date: 'd' });
		add('changes', 2, { when: 'c', was: 'Alex', now: '', by: 'Alex', job: 'Stream', date: 'd' });
		const two = await swapEntries(db, 2);
		expect(two.map((e) => e.name)).toEqual(['Sam', 'Swap 0', 'Swap 1']);
		expect(two[0]).toMatchObject({ freed: 'Camera', submitted: 'b' });
		expect((await swapEntries(db)).map((e) => e.name)).toEqual([
			'Sam',
			'Alex',
			'Swap 0',
			'Swap 1',
			'Swap 2'
		]);
	});
});
