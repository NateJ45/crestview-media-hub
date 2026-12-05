// Voice rooms on the sidecar (workers/realtime/src/voice.ts): the room object keeps who is in a call
// only while they are in it, counts whole minutes once, drops people gone quiet, caps the call, and
// the socket nudge carries a room id and a counter, never a name. Placeholder names only.
import { describe, expect, it } from 'vitest';
import {
	MAX_VOICE,
	VOICE_STALE_MS,
	applyVoiceOp,
	minutesDue,
	parseVoiceOp,
	voiceNudge,
	type Members
} from '../../workers/realtime/src/voice.js';

const MIN = 60_000;
const join = (who: string, session = `sess-${who}-0001`, mid = '0') =>
	({ op: 'join', room: 'team:av', who, session, mid }) as const;

describe('parseVoiceOp', () => {
	it('keeps only checked fields', () => {
		expect(parseVoiceOp({ op: 'list', room: 'team:av', extra: 'x' })).toEqual({
			op: 'list',
			room: 'team:av'
		});
		expect(parseVoiceOp(join('Sam'))).toEqual(join('Sam'));
		expect(parseVoiceOp({ op: 'beat', room: 'team:av', who: 'Sam', muted: 'yes' })).toEqual({
			op: 'beat',
			room: 'team:av',
			who: 'Sam',
			muted: false
		});
	});
	it('refuses bad rooms, sessions, mids and ops', () => {
		expect(parseVoiceOp({ op: 'list', room: '../x' })).toBeNull();
		expect(parseVoiceOp({ ...join('Sam'), session: 'bad id' })).toBeNull();
		expect(parseVoiceOp({ ...join('Sam'), mid: 'a b' })).toBeNull();
		expect(parseVoiceOp({ op: 'shout', room: 'team:av', who: 'Sam' })).toBeNull();
		expect(parseVoiceOp(null)).toBeNull();
	});
});

describe('the nudge', () => {
	it('is a room id and a counter only', () => {
		expect(JSON.parse(voiceNudge('team:av', 4))).toEqual({
			type: 'voice',
			room: 'team:av',
			rev: 4
		});
	});
});

describe('minutesDue', () => {
	it('counts whole minutes and moves the mark by them', () => {
		expect(minutesDue(0, 2.5 * MIN)).toEqual({ minutes: 2, next: 2 * MIN });
		expect(minutesDue(0, 2.5 * MIN, true).minutes).toBe(3);
		expect(minutesDue(0, 2.2 * MIN, true).minutes).toBe(2);
		expect(minutesDue(5, 1).minutes).toBe(0);
	});
});

describe('applyVoiceOp', () => {
	it('joins, lists, beats and leaves, counting each minute once', () => {
		let m: Members = {};
		let r = applyVoiceOp(m, join('Sam'), 0);
		expect(r.changed).toBe(true);
		expect(r.reply).toEqual({ ok: true, prev: null, minutes: 0 });
		m = r.members;
		r = applyVoiceOp(m, { op: 'beat', room: 'team:av', who: 'Sam', muted: false }, MIN + 10);
		expect(r.reply).toEqual({ in: true, minutes: 1 });
		expect(r.changed).toBe(false);
		m = r.members;
		// A second beat in the same minute counts nothing more.
		r = applyVoiceOp(m, { op: 'beat', room: 'team:av', who: 'Sam', muted: true }, MIN + 20);
		expect(r.minutes).toBe(0);
		expect(r.changed).toBe(true); // muted changed: the screens refresh
		m = r.members;
		r = applyVoiceOp(m, { op: 'list', room: 'team:av' }, MIN + 30);
		expect(r.reply).toEqual({
			members: [{ who: 'Sam', s: 'sess-Sam-0001', m: '0', mu: true, j: 0 }]
		});
		r = applyVoiceOp(m, { op: 'leave', room: 'team:av', who: 'Sam' }, MIN + 70_000);
		expect(r.reply).toEqual({ prev: { s: 'sess-Sam-0001', m: '0' }, minutes: 1 });
		expect(r.members).toEqual({});
	});

	it('hands back the older connection when the same person joins again', () => {
		const m = applyVoiceOp({}, join('Sam'), 0).members;
		const r = applyVoiceOp(m, join('Sam', 'sess-Sam-0002', '1'), 10);
		expect(r.reply).toEqual({ ok: true, prev: { s: 'sess-Sam-0001', m: '0' }, minutes: 0 });
		expect(Object.keys(r.members)).toEqual(['Sam']);
	});

	it('drops someone gone quiet, counting only up to their last beat', () => {
		let m = applyVoiceOp({}, join('Sam'), 0).members;
		m = applyVoiceOp(m, { op: 'beat', room: 'team:av', who: 'Sam', muted: false }, MIN).members;
		const r = applyVoiceOp(m, { op: 'list', room: 'team:av' }, MIN + VOICE_STALE_MS + 1);
		expect(r.members).toEqual({});
		expect(r.changed).toBe(true);
		expect(r.minutes).toBe(0); // the minute was counted by the beat
	});

	it('refuses a newcomer when the call is full', () => {
		let m: Members = {};
		for (let i = 0; i < MAX_VOICE; i++)
			m = applyVoiceOp(m, join(`P${i}`, `sess-p${i}-0001`), 0).members;
		const r = applyVoiceOp(m, join('Pat'), 1);
		expect(r.reply).toEqual({ ok: false, full: true });
	});

	it('says "not in" to a beat from someone not in the call', () => {
		expect(
			applyVoiceOp({}, { op: 'beat', room: 'team:av', who: 'Pat', muted: false }, 0).reply
		).toEqual({ in: false, minutes: 0 });
	});
});
