// Feedback over the real migrations (node:sqlite): checks, the daily limit, triage, archive
// (never delete), the "Needs you" row and who may do what. Placeholder content only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import { adminQueue } from '#lib/admin-queue.js';
import { PER_PERSON_PER_DAY, cleanPath, fixDoor, guideTeam } from '#lib/feedback.js';
import { can, type AnyRole } from './access';
import { requireCan } from './guards';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	countNewFeedback,
	listFeedback,
	sendFeedback,
	setFeedbackArchived,
	setFeedbackState
} from './feedback';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const pat = { person: 'Pat', name: 'Pat' };
const good = { message: 'The list jumps.', doing: 'Reading', kind: 'broke', path: '/my?x=1' };
const at = (min: number) => new Date(Date.parse('2026-11-25T12:00:00Z') + min * 60_000);

describe('"Suggest a fix" on a guide or a lesson', () => {
	it('is for the worship leader on the worship shelf, for Creative only when every job is theirs', () => {
		expect(guideTeam([], 'worship')).toBe('worship');
		expect(guideTeam([])).toBe('av');
		expect(guideTeam(['pp'])).toBe('av');
		expect(guideTeam(['photo', 'video'])).toBe('creative');
		expect(guideTeam(['photo', 'sound'])).toBe('av');
	});

	it('gives the leader a door to the words, open for editing', () => {
		const note = { doing: 'Reading the guide "No picture"', path: '/wiki/no-picture' };
		expect(fixDoor(note)).toBe('/wiki/no-picture?edit=1');
		expect(fixDoor({ ...note, doing: 'Words on this screen' })).toBeNull();
		expect(fixDoor({ ...note, path: '' })).toBeNull();
	});
});

describe('feedback', () => {
	it('stores the words, the path without its query, and the Sunday tick', async () => {
		const r = await sendFeedback(db, pat, { ...good, sunday: true }, at(0));
		expect(r.ok).toBe(true);
		expect((await listFeedback(db))[0]).toMatchObject({
			name: 'Pat',
			path: '/my',
			kind: 'broke',
			state: 'new',
			sunday: true,
			archived: false
		});
	});
	it('refuses an empty message, a wrong kind, long words and nobody', async () => {
		for (const bad of [
			{ ...good, message: '  ' },
			{ ...good, kind: 'rant' },
			{ ...good, message: 'x'.repeat(1001) }
		])
			expect((await sendFeedback(db, pat, bad)).ok).toBe(false);
		expect((await sendFeedback(db, { person: '', name: '' }, good)).ok).toBe(false);
		expect(await listFeedback(db)).toEqual([]);
	});
	it('limits each person to a few a day, not everyone together', async () => {
		for (let i = 0; i < PER_PERSON_PER_DAY; i++)
			expect((await sendFeedback(db, pat, good, at(i))).ok).toBe(true);
		const over = await sendFeedback(db, pat, good, at(60));
		expect(over).toMatchObject({ ok: false, status: 429 });
		expect((await sendFeedback(db, { person: 'Sam', name: 'Sam' }, good, at(61))).ok).toBe(true);
		expect((await sendFeedback(db, pat, good, at(60 * 25))).ok).toBe(true);
	});
	it('moves through new, noted and done, and archives without deleting', async () => {
		await sendFeedback(db, pat, good, at(0));
		const [f] = await listFeedback(db);
		expect(await countNewFeedback(db)).toBe(1);
		expect((await setFeedbackState(db, f.id, 'noted', 'Sam')).ok).toBe(true);
		expect((await setFeedbackState(db, f.id, 'gone', 'Sam')).ok).toBe(false);
		expect((await setFeedbackState(db, 'nope', 'done', 'Sam')).ok).toBe(false);
		expect(await countNewFeedback(db)).toBe(0);
		await setFeedbackArchived(db, f.id, true, 'Sam');
		expect((await listFeedback(db))[0]).toMatchObject({ archived: true, state: 'noted' });
		await setFeedbackArchived(db, f.id, false, 'Sam');
		expect((await listFeedback(db))[0].archived).toBe(false);
	});
	it('never keeps a signed link or an outside address as the path', () => {
		expect(cleanPath('/go/confirm/abc.def')).toBe('/go');
		expect(cleanPath('/cal/abc.ics')).toBe('/cal');
		expect(cleanPath('//evil.example')).toBe('');
		expect(cleanPath('https://evil.example')).toBe('');
		expect(cleanPath(7)).toBe('');
	});
	it('is a "Needs you" row only when something is new', () => {
		const q = { cant: [], asked: 0, offers: [], weeks: [], enquiries: 0, signOffs: [] };
		expect(adminQueue({ ...q, sync: 'ok' })).toEqual([]);
		expect(adminQueue({ ...q, feedback: 2, sync: 'ok' })[0]).toMatchObject({
			key: 'feedback',
			href: '/admin/feedback',
			title: '2 new pieces of feedback'
		});
	});
	it('gives the worship team the feedback sheet but no team area, and triage to leaders', () => {
		for (const r of ['worship', 'worshipLead'] as AnyRole[]) {
			expect(can([r], 'feedback.send')).toBe(true);
			expect(can([r], 'team.enter')).toBe(false);
		}
		const locals = {
			user: { id: 'u', email: 'sam@example.com', name: 'Sam' },
			rota: 'Sam',
			role: 'volunteer',
			roles: ['volunteer'],
			shared: false
		} as unknown as App.Locals;
		const url = new URL('https://hub.example/admin/feedback');
		for (const cap of ['feedback.triage', 'newcomers.manage', 'firstSunday.edit'] as const) {
			try {
				requireCan(locals, cap, url);
				throw new Error('let in');
			} catch (e) {
				expect(isHttpError(e) && e.status, cap).toBe(403);
			}
		}
	});
});
