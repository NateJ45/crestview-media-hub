// Build C's pure rules (src/lib/chat-hub.ts): commands, polls, reminders, group mentions,
// bookmarks, workflows, the pack-down note and the meet-someone pairing. Placeholder names only.
import { describe, expect, it } from 'vitest';
import {
	HUB_ROOMS,
	PRIVATE_HUB_ROOMS,
	cleanBookmark,
	cleanLine,
	cleanPath,
	cleanWorkflow,
	groupMentions,
	handoffBody,
	hubDef,
	isHookId,
	isHookToken,
	jobDef,
	pairUp,
	parseCommand,
	parseFilters,
	hasChatFilters,
	filterChips,
	withoutFilter,
	parsePoll,
	parseRemind,
	weeklyDue
} from './chat-hub';
import { isRoomId } from './chat';

describe('made rooms', () => {
	it('every hub room has an id the chat accepts and a definition', () => {
		for (const r of HUB_ROOMS) {
			expect(isRoomId(`hub:${r.slug}`)).toBe(true);
			expect(hubDef(`hub:${r.slug}`)?.slug).toBe(r.slug);
			expect(r.rules.length).toBeGreaterThan(0);
		}
		expect(isRoomId('hub:Not-A-Room!')).toBe(false);
		expect(PRIVATE_HUB_ROOMS).toContain('hub:prayer');
	});
	it('job rooms are only the six jobs', () => {
		expect(jobDef('job:camera')?.job).toBe('Camera');
		expect(isRoomId('job:lighting')).toBe(false);
	});
});

describe('lines', () => {
	it('cleans words and keeps only hub paths', () => {
		expect(cleanLine('  a \n line  ')).toBe('a line');
		expect(cleanPath('/my/gear')).toBe('/my/gear');
		expect(cleanPath('//evil.example')).toBeFalsy();
		expect(cleanPath('https://example.com')).toBeFalsy();
	});
});

describe('slash commands', () => {
	it('parses the known commands only', () => {
		expect(parseCommand('/whos-on')?.name).toBe('whos-on');
		expect(parseCommand('/gear tripod')).toEqual({ name: 'gear', args: 'tripod' });
		expect(parseCommand('/remind me in 10 min check the mics')?.name).toBe('remind');
		expect(parseCommand('/nope')).toBe(null);
		expect(parseCommand('hello /whos-on')).toBe(null);
	});
	it('a poll needs a question and two to ten options', () => {
		expect(parsePoll('Lunch? | Pizza | Tacos')).toEqual({
			question: 'Lunch?',
			options: ['Pizza', 'Tacos']
		});
		expect(parsePoll('Lunch? | Pizza')).toBe(null);
	});
	it('reminders take relative and day words, never the past or months ahead', () => {
		const now = new Date('2026-12-05T15:00:00Z');
		expect(parseRemind('me in 10 min check the mics', now)?.at.toISOString()).toBe(
			'2026-12-05T15:10:00.000Z'
		);
		expect(parseRemind('me in 2 hours charge batteries', now)?.words).toBe('charge batteries');
		expect(parseRemind('me tomorrow 8:30am bring cables', now)?.words).toBe('bring cables');
		expect(parseRemind('me in 10 min', now)).toBe(null);
		expect(parseRemind('me in 999 days far away', now)).toBe(null);
	});
});

describe('group mentions', () => {
	it('finds each group once and ignores emails', () => {
		expect(groupMentions('@camera and @camera, @leaders please')).toEqual(['camera', 'leaders']);
		expect(groupMentions('mail pat@camera.example')).toEqual([]);
		expect(groupMentions('@this-sunday-crew ready?')).toEqual(['this-sunday-crew']);
		expect(groupMentions('@room and @leaders')).toEqual(['room', 'leaders']);
	});
});

describe('bookmarks and webhooks', () => {
	it('a bookmark is a hub path or a plain https link', () => {
		expect(cleanBookmark('Gear', '/my/gear').ok).toBe(true);
		expect(cleanBookmark('Docs', 'https://example.com/a').ok).toBe(true);
		expect(cleanBookmark('Bad', 'javascript:alert(1)').ok).toBe(false);
		expect(cleanBookmark('Creds', 'https://user@example.com').ok).toBe(false);
		expect(cleanBookmark('', '/my/gear').ok).toBe(false);
	});
	it('webhook ids and tokens have one shape', () => {
		expect(isHookId('h_0123456789abcdef')).toBe(true);
		expect(isHookId('h_xyz')).toBe(false);
		expect(isHookToken('a'.repeat(40))).toBe(true);
		expect(isHookToken('a'.repeat(39))).toBe(false);
	});
});

describe('workflows', () => {
	it('checks the trigger, when and words', () => {
		expect(
			cleanWorkflow({
				room: 'hub:announcements',
				trigger: 'weekly',
				when: '0@08:00',
				action: 'post',
				words: 'Good morning'
			}).ok
		).toBe(true);
		expect(
			cleanWorkflow({
				room: 'hub:announcements',
				trigger: 'weekly',
				when: '9@25:00',
				action: 'post',
				words: 'x'
			}).ok
		).toBe(false);
		expect(
			cleanWorkflow({
				room: 'hub:announcements',
				trigger: 'weekly',
				when: '0@08:00',
				action: 'post',
				words: ''
			}).ok
		).toBe(false);
	});
	it('a weekly workflow is due once its day and time arrive', () => {
		expect(weeklyDue('0@08:00', { day: 0, hhmm: '08:05', date: '2026-12-06' })).toBe('2026-12-06');
		expect(weeklyDue('0@08:00', { day: 0, hhmm: '07:59', date: '2026-12-06' })).toBe(null);
		expect(weeklyDue('0@08:00', { day: 1, hhmm: '09:00', date: '2026-12-07' })).toBe(null);
	});
});

describe('pack-down note, filters and pairing', () => {
	it('the note keeps only filled fields', () => {
		expect(handoffBody({ left: 'Projector', away: '', broken: 'Mic 3' })).toBe(
			'Pack-down note\nLeft on: Projector\nStill broken: Mic 3'
		);
		expect(handoffBody({})).toBe('');
	});
	it('reads search filters', () => {
		const { words, f } = parseFilters('from:Pat in:#help-desk has:file after:2026-12-01 mic');
		expect(words).toBe('mic');
		expect(f).toMatchObject({ from: 'pat', room: 'help-desk', hasFile: true, after: '2026-12-01' });
	});
	it('reads picture and day filters, and keeps anything odd as plain words', () => {
		const a = parseFilters('has:picture on:2026-12-06');
		expect(a.words).toBe('');
		expect(a.f).toMatchObject({ hasPicture: true, after: '2026-12-06', before: '2026-12-06' });
		expect(hasChatFilters(a.f)).toBe(true);
		expect(filterChips(a.f).map((c) => c.label)).toEqual(['Has a picture', 'On 2026-12-06']);
		expect(withoutFilter('mic has:picture on:2026-12-06', 'on:2026-12-06')).toBe('mic has:picture');
		// A bad day, a quote or SQL-looking value is not a filter: it stays in the words.
		const b = parseFilters("after:2026-13-45 from:x';drop in:a%b");
		expect(hasChatFilters(b.f)).toBe(false);
		expect(b.words).toBe("after:2026-13-45 from:x';drop in:a%b");
	});
	it('reads is:saved and a trailing star as bound flags, never as SQL', () => {
		const a = parseFilters('is:saved mic* from:Pat');
		expect(a.f).toMatchObject({ saved: true, prefix: true, from: 'pat' });
		expect(a.words).toBe('mic');
		expect(filterChips(a.f).map((c) => c.label)).toContain('Saved by you');
		expect(hasChatFilters(parseFilters('is:saved').f)).toBe(true);
		// Not a known state, and a star in the middle: both stay plain words.
		const b = parseFilters('is:starred a*b');
		expect(b.f.saved).toBe(false);
		expect(b.f.prefix).toBe(false);
		expect(b.words).toBe('is:starred a*b');
		expect(withoutFilter('mic is:saved has:file', 'is:saved')).toBe('mic has:file');
	});
	it('pairs people across teams, each once, the same way for the same month', () => {
		const people = [
			{ key: 'Sam', team: 'av' },
			{ key: 'Pat', team: 'creative' },
			{ key: 'Jordan', team: 'av' },
			{ key: 'Alex', team: 'creative' }
		];
		const a = pairUp(people, '2026-12');
		expect(a).toEqual(pairUp(people, '2026-12'));
		for (const [x, y] of a)
			expect(people.find((p) => p.key === x)!.team).not.toBe(people.find((p) => p.key === y)!.team);
		expect(new Set(a.flat()).size).toBe(a.length * 2);
	});
});
