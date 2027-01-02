// The sign-ups list's words (docs/DESIGN.md "Sign-ups list"). Placeholder names only.
import { describe, expect, it } from 'vitest';
import { rolesOf, type AnyRole } from './capabilities.js';
import { onWords, sinceWords } from './since.js';
import {
	MOVES,
	REPLY_SUBJECT,
	addHref,
	elsewhereWords,
	mayAnswer,
	replyLink,
	replyWords,
	stageWords,
	type SignupTeam
} from './signups.js';

// Saturday, January 2, 2027, 3:00 pm at church.
const NOW = Date.parse('2027-01-02T20:00:00Z');

describe('how long somebody has waited', () => {
	it.each([
		['2027-01-02T14:10:00Z', 'since 9:10 AM today', 'today'],
		['2027-01-01T20:00:00Z', 'since yesterday', 'yesterday'],
		// Late on Friday at church is already Saturday in London: church days count.
		['2027-01-02T04:30:00Z', 'since yesterday', 'yesterday'],
		['2026-12-27T17:00:00Z', 'since Sunday', 'on Sunday'],
		['2026-12-26T17:00:00Z', 'since December 26, 7 days', 'on December 26'],
		['2026-12-20T17:00:00Z', 'since December 20, 13 days', 'on December 20']
	])('%s is "%s"', (iso, since, on) => {
		expect(sinceWords(iso, NOW)).toBe(since);
		expect(onWords(iso, NOW)).toBe(on);
	});
	it('says nothing without a time', () => {
		for (const none of ['', null, undefined, 'soon']) {
			expect(sinceWords(none, NOW)).toBe('');
			expect(onWords(none, NOW)).toBe('');
		}
	});
});

describe('the note Reply starts', () => {
	const quinn = {
		name: 'Quinn Newcomer',
		contact: 'quinn@example.com',
		jobs: 'Camera and Sound',
		question: 'Do I need to know anything first?'
	};
	const me = { name: 'Morgan', team: 'av' };

	it('greets them, says who is writing and carries what they asked', () => {
		expect(replyWords(quinn, me)).toBe(
			[
				'Hi Quinn,',
				'This is Morgan from the AV team at Crestview. Thank you for signing up for Camera and Sound.',
				'You asked: "Do I need to know anything first?"',
				'',
				'Morgan'
			].join('\n\n')
		);
	});
	it('leaves out what there is not: no job picked, no question, nobody to sign it', () => {
		expect(replyWords({ ...quinn, jobs: '', question: null }, { name: '', team: 'av' })).toBe(
			'Hi Quinn,\n\nThank you for signing up.'
		);
		expect(replyWords({ ...quinn, question: ' ', sunday: 'Sunday, January 10' }, me)).toContain(
			'You asked to come on Sunday, January 10.'
		);
	});
	it('opens their own mail, to the bare address only', () => {
		const link = replyLink(quinn, me)!;
		expect(link.by).toBe('email');
		const [to, query] = link.href.split('?');
		expect(to).toBe('mailto:quinn@example.com');
		const q = new URLSearchParams(query);
		expect([...q.keys()]).toEqual(['subject', 'body']);
		expect(q.get('subject')).toBe(REPLY_SUBJECT);
		expect(q.get('body')).toBe(replyWords(quinn, me).replace(/\n/g, '\r\n'));
	});
	it('never lets a name, a question or a contact add a recipient', () => {
		const nasty = {
			name: 'Quinn&cc=a@example.com',
			contact: 'quinn@example.com?bcc=b@example.com',
			jobs: 'Camera',
			question: 'Hi&bcc=c@example.com\r\nBcc: d@example.com'
		};
		const q = new URLSearchParams(replyLink(nasty, me)!.href.split('?')[1]);
		expect([...q.keys()]).toEqual(['subject', 'body']);
	});
	it('opens messages for a phone number, and nothing for anything else', () => {
		const text = replyLink({ ...quinn, contact: '(555) 010-2000' }, me)!;
		expect(text.by).toBe('text');
		expect(text.href).toMatch(/^sms:5550102000\?&body=Hi%20Quinn/);
		expect(replyLink({ ...quinn, contact: 'ask my mom' }, me)).toBeNull();
	});
});

describe('where somebody can get to', () => {
	it('offers every place once, and says what is now true of them', () => {
		expect(MOVES.map((m) => m.to)).toEqual(['contacted', 'tried', 'joined', 'closed', 'new']);
		expect(MOVES.map((m) => m.said('Quinn'))).toEqual([
			'Quinn has an answer.',
			'Quinn tried a Sunday.',
			'Quinn joined.',
			'Quinn is not going ahead.',
			'Quinn is waiting for an answer again.'
		]);
		expect(stageWords('contacted')).toBe('Answered');
	});
});

describe('who may answer', () => {
	it('whoever leads a team the sign-up is for, and nobody who only reads it', () => {
		const may = (roles: AnyRole[], ...teams: SignupTeam[]) => mayAnswer(roles, teams);
		const creative = rolesOf('volunteer', [], ['creative:member', 'creative:lead']);
		const worship = rolesOf('volunteer', [], ['worship:member', 'worship:lead']);
		expect(may(rolesOf('coordinator'), 'av')).toBe(true);
		expect(may(rolesOf('coordinator'), 'creative')).toBe(false);
		expect(may(creative, 'av')).toBe(false);
		// "Not sure yet" is both desks': either answers.
		expect(may(creative, 'av', 'creative')).toBe(true);
		expect(may(worship, 'worship')).toBe(true);
		expect(may(rolesOf('admin'), 'av') && may(rolesOf('admin'), 'worship')).toBe(true);
		for (const roles of [['guest', 'pastor'], rolesOf('volunteer', ['pastor'])] as AnyRole[][])
			expect(may(roles, 'av', 'creative', 'worship')).toBe(false);
	});
});

describe('Add to the team', () => {
	const av = rolesOf('coordinator');
	const creative = rolesOf('volunteer', [], ['creative:member', 'creative:lead']);
	it('opens the form that fits who is looking, filled in from the sign-up', () => {
		const both = { id: '7', teams: ['av', 'creative'] as const };
		expect(addHref(both, av)).toBe('/my/team/people?team=av&from=7');
		expect(addHref(both, creative)).toBe('/my/team/people?team=creative&from=7');
	});
	it('is not offered for the band (its own "Add"), nor to somebody who may not add people', () => {
		expect(addHref({ id: '7', teams: ['worship'] }, rolesOf('admin'))).toBeNull();
		expect(addHref({ id: '7', teams: ['av'] }, creative)).toBeNull();
		expect(addHref({ id: '7', teams: ['av'] }, ['guest', 'pastor'])).toBeNull();
	});
});

describe('who is waiting on another team', () => {
	const who = { names: { worship: ['Jordan'] }, write: 'direct' as const, direct: [] };
	it('says how many and who has them', () => {
		expect(elsewhereWords([{ team: 'worship', waiting: 1 }], who)).toBe(
			'1 for Worship is with Jordan.'
		);
		expect(
			elsewhereWords([{ team: 'creative', waiting: 2 }], {
				...who,
				names: { creative: ['Casey', 'Jo'] }
			})
		).toBe('2 for Creative are with Casey and Jo.');
	});
	it('names the hub’s admin where the team has no leader, and nobody where it cannot', () => {
		expect(
			elsewhereWords([{ team: 'worship', waiting: 1 }], { ...who, names: { admin: ['Pat'] } })
		).toBe('1 for Worship is with Pat: that team has no leader yet.');
		expect(elsewhereWords([{ team: 'worship', waiting: 2 }], null)).toBe(
			"2 for Worship are with that team's leaders."
		);
	});
	it('says nothing when nobody waits', () => {
		expect(elsewhereWords([{ team: 'worship', waiting: 0 }], who)).toBe('');
		expect(elsewhereWords([], who)).toBe('');
	});
});
