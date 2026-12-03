// Home modules 4 (the note) and 8 (invitations), pure: who is offered what and when, the fold
// of the note, the live-run and tours-off rules, and the calm wording. A fixed clock, placeholder
// names, no D1.
import { describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { INVITE_KEYS, inviteMetaOf, inviteWords, type InviteKey } from '#lib/invites.js';
import { defaultJobWording, JOB_KEYS_ALL } from '#lib/job-wording.js';
import { noteOpens, validateNote } from '#lib/coordinator-note.js';
import type { Membership, TeamId, TeamLevel } from '#lib/teams.js';
import { modulesFor } from './index.js';
import { MAX_INVITES, putAway } from './invite.js';
import type { HomeData, HomeInput, HomePerson, InviteFacts } from './types.js';

const NOW = new Date('2026-12-02T15:00:00Z');
const DAY = 86_400_000;
const team = (t: TeamId, derived: boolean, level: TeamLevel = 'member'): Membership => ({
	team: t,
	level,
	derived
});
const person = (teams: Membership[], roles: AnyRole[] = ['volunteer']): HomePerson => ({
	rota: 'Sam Placeholder',
	roles,
	teams
});

const jobs = Object.fromEntries(JOB_KEYS_ALL.map((k) => [k, defaultJobWording(k)]));
const facts = (over: Partial<InviteFacts> = {}): InviteFacts => ({
	quietUntil: null,
	mine: [],
	open: {},
	looking: [],
	interested: [],
	notNow: {},
	words: Object.fromEntries(
		INVITE_KEYS.map((k) => [k, inviteWords(k, jobs, null)])
	) as InviteFacts['words'],
	...over
});
const base = (over: Partial<HomeData> = {}): HomeData => ({
	today: '2026-12-02',
	live: false,
	next: null,
	welcome: false,
	deskPosts: 0,
	since: '2026-11-25T00:00:00.000Z',
	quietBefore: false,
	news: [],
	recapNew: null,
	guides: [],
	courses: [],
	welcomed: [],
	shoots: [],
	posts: [],
	photos: [],
	recap: null,
	together: { sundays: 0, posts: 0, lessons: 0, shoots: 0 },
	helpCards: 0,
	setUp: null,
	resume: null,
	nexts: [],
	...over
});
const run = (p: HomePerson, d: HomeData): HomeInput => ({ person: p, now: NOW, data: d });
const cards = (p: HomePerson, f: InviteFacts | undefined, over: Partial<HomeData> = {}) => {
	const v = modulesFor(run(p, base({ invite: f, ...over }))).find((m) => m.id === 'invite')?.view;
	return v?.kind === 'invite' ? v.cards : [];
};
const keys = (c: ReturnType<typeof cards>) => c.map((x) => x.key);

const av = person([team('av', true)]);

describe('invitations: chosen only where short', () => {
	it('offers nothing when no team is short', () => {
		expect(cards(av, facts())).toEqual([]);
		expect(cards(av, undefined)).toEqual([]);
	});

	it('offers a job with open Sundays, with its count and its confidence line', () => {
		const c = cards(av, facts({ open: { stream: 3 } }));
		expect(keys(c)).toEqual(['stream']);
		expect(c[0].openLine).toBe("You'd help fill 3 open Sundays.");
		expect(c[0].need).toBe(defaultJobWording('stream').need);
		expect(c[0].state).toBe('invite');
	});

	it('says one Sunday, not "1 open Sundays"', () => {
		expect(cards(av, facts({ open: { cam: 1 } }))[0].openLine).toBe(
			"You'd help fill 1 open Sunday."
		);
	});

	it('offers Photo, Video or Social only when flagged "Looking for people"', () => {
		expect(keys(cards(av, facts({ looking: ['photo'] })))).toEqual(['photo']);
		expect(keys(cards(av, facts({ looking: ['social'] })))).toEqual(['social']);
		// A flagged job with no open Sundays has no open line.
		expect(cards(av, facts({ looking: ['photo'] }))[0].openLine).toBeNull();
	});

	it('puts flagged first, then the most open Sundays', () => {
		const f = facts({ open: { sound: 2, pp: 5 }, looking: ['social'] });
		expect(keys(cards(av, f))).toEqual(['social', 'pp']);
	});

	it('fills tokens from the live count, and never shows braces', () => {
		const words = inviteWords('social', jobs, {
			looking: true,
			fields: { open: 'Help with {openSundays} {nothing} posts.' }
		});
		const c = cards(
			av,
			facts({
				looking: ['social'],
				open: { social: 4 },
				words: { ...facts().words, social: words }
			})
		);
		expect(c[0].openLine).toBe('Help with 4 posts.');
	});
});

describe('invitations: never', () => {
	const short = facts({ open: { sound: 2, stream: 2, cam: 2 } });

	it('a job the person already does', () => {
		expect(keys(cards(av, { ...short, mine: ['sound'] }))).toEqual(['stream', 'cam']);
		expect(cards(av, { ...short, mine: ['sound', 'stream', 'cam'] })).toEqual([]);
	});

	it('to anyone on a youth team', () => {
		expect(cards(person([team('av', true), team('youth', false)]), short)).toEqual([]);
		expect(cards(person([team('youth', false)]), short)).toEqual([]);
	});

	it('to coordinators, or to people with no team', () => {
		expect(cards(person([], ['coordinator']), short)).toEqual([]);
		expect(cards(person([]), short)).toEqual([]);
	});

	it('worship cannot be an invitation at all', () => {
		expect(INVITE_KEYS.some((k) => /worship|youth/.test(k))).toBe(false);
		const f = facts({ looking: ['worship' as InviteKey, 'youth' as InviteKey] });
		expect(cards(av, f)).toEqual([]);
	});

	it('during a live run', () => {
		expect(cards(av, short, { live: true })).toEqual([]);
	});

	it('while the welcome leads, or in the newcomer quiet weeks', () => {
		expect(cards(av, short, { welcome: true })).toEqual([]);
		expect(cards(av, { ...short, quietUntil: '2026-12-02' })).toEqual([]);
		expect(cards(av, { ...short, quietUntil: '2026-12-01' }).length).toBeGreaterThan(0);
	});

	it('when the tours switch is off', () => {
		expect(cards(av, short, { toursOff: true })).toEqual([]);
	});

	it('for twelve weeks after "Not now", for that key only', () => {
		const at = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();
		expect(putAway(at(83), NOW)).toBe(true);
		expect(putAway(at(85), NOW)).toBe(false);
		expect(putAway(undefined, NOW)).toBe(false);
		expect(keys(cards(av, { ...short, notNow: { sound: at(10) } }))).toEqual(['stream', 'cam']);
		expect(keys(cards(av, { ...short, notNow: { sound: at(90) } }))).toContain('sound');
	});
});

describe('invitations: how many, and after "I\'m interested"', () => {
	it('at most two, and the page draws one on a phone', () => {
		const c = cards(av, facts({ open: { sound: 1, pp: 1, stream: 1, cam: 1 } }));
		expect(c).toHaveLength(MAX_INVITES);
		expect(MAX_INVITES).toBe(2);
	});

	it('shows thanks for two weeks, first, then stops offering that key', () => {
		const at = (d: number) => new Date(NOW.getTime() - d * DAY).toISOString();
		const f = facts({ open: { sound: 2, stream: 2 }, interested: [{ key: 'sound', at: at(2) }] });
		const c = cards(av, f);
		expect(c.map((x) => [x.key, x.state])).toEqual([
			['sound', 'thanks'],
			['stream', 'invite']
		]);
		const old = cards(av, { ...f, interested: [{ key: 'sound', at: at(20) }] });
		expect(old.map((x) => x.key)).toEqual(['stream']);
	});

	it('uses calm words: no countdown, no pressure', () => {
		const text = JSON.stringify(
			cards(av, facts({ open: { sound: 3, cam: 3 }, looking: ['social'] }))
		);
		expect(text).not.toMatch(/hurry|only \d|last chance|deadline|urgent|—/i);
	});
});

describe('invitation words', () => {
	it('come from job wording, and an invite row may override the open line and flag', () => {
		expect(inviteWords('photo', jobs, null).text).toBe(defaultJobWording('photo').text);
		expect(inviteWords('photo', jobs, { looking: true, fields: { open: 'Help us.' } }).open).toBe(
			'Help us.'
		);
		expect(inviteWords('social', jobs, null).name).toBe('Social');
	});

	it('read only valid fields from a stored row', () => {
		const m = inviteMetaOf({ looking: true, text: '<b>hi</b>', need: 'Fine.', why: 5 });
		expect(m.looking).toBe(true);
		expect(m.fields).toEqual({ need: 'Fine.' });
	});
});

describe('the coordinators note', () => {
	const note = {
		title: 'Advent',
		body: 'Rehearsal moves to Thursday.',
		version: 'v1',
		read: false
	};
	const view = (p: HomePerson, d: Partial<HomeData>) =>
		modulesFor(run(p, base(d))).find((m) => m.id === 'note')?.view;

	it('opens once per version, then folds', () => {
		expect(view(av, { note })).toMatchObject({ kind: 'note', open: true, title: 'Advent' });
		expect(view(av, { note: { ...note, read: true } })).toMatchObject({ open: false });
		expect(noteOpens({ title: 't', body: 'b', version: 'v2' }, 'v1', false)).toBe(true);
		expect(noteOpens({ title: 't', body: 'b', version: 'v2' }, 'v2', false)).toBe(false);
	});

	it('stays folded when tours are off, and is not drawn during a live run or with no note', () => {
		expect(view(av, { note, toursOff: true })).toMatchObject({ open: false });
		expect(view(av, { note, live: true })).toBeUndefined();
		expect(view(av, { note: null })).toBeUndefined();
	});

	it('shows to everyone with a team, and coordinators, not to people with none', () => {
		expect(view(person([team('creative', false)]), { note })).toBeDefined();
		expect(view(person([team('youth', false)]), { note })).toBeDefined();
		expect(view(person([], ['coordinator']), { note })).toBeDefined();
		expect(view(person([]), { note })).toBeUndefined();
	});

	it('an unread note rises under the greeting and next Sunday; a read one keeps its place', () => {
		const order = (n: typeof note) =>
			modulesFor(
				run(
					av,
					base({
						note: n,
						next: { date: '2026-12-06', roles: ['Sound'], time: null, shadow: false },
						helpCards: 2,
						setUp: 'card'
					})
				)
			).map((m) => m.id);
		const unread = order(note);
		expect(unread.indexOf('note')).toBe(unread.indexOf('next') + 1);
		const read = order({ ...note, read: true });
		expect(read.indexOf('note')).toBeGreaterThan(read.indexOf('help'));
	});

	it('is plain, short and tidy', () => {
		expect(validateNote({ title: '', body: 'x' }).ok).toBe(false);
		expect(validateNote({ title: 'T', body: '<script>x</script>' }).ok).toBe(false);
		expect(validateNote({ title: 'T', body: 'x'.repeat(601) }).ok).toBe(false);
		expect(validateNote({ title: ' T ', body: ' a \n\n b ' })).toEqual({
			ok: true,
			title: 'T',
			body: 'a\nb'
		});
	});
});
