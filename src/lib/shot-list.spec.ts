// The shot list reader and writer: conventions, old plain lists, keys, times, filters, situations.
import { describe, expect, it } from 'vitest';
import {
	allShots,
	cleanSituations,
	hasJobTags,
	headingTime,
	parseShotList,
	progressWords,
	sectionAt,
	serializeShotList,
	shotCounts,
	shotListWords,
	shotProgress,
	shotShows,
	splitNotes
} from './shot-list';

const texts = (brief: string) => allShots(parseShotList(brief)).map((s) => s.text);

describe('old plain lists keep working', () => {
	it('trims bullets and numbers and drops blank lines', () => {
		const s = parseShotList('- Wide of the room\n\n2. Welcome table\n* Choir\n• Doors\n3) Kids');
		expect(s).toHaveLength(1);
		expect(s[0].heading).toBeNull();
		expect(texts('- Wide of the room\n\n2. Welcome table\n* Choir')).toEqual([
			'Wide of the room',
			'Welcome table',
			'Choir'
		]);
		expect(s[0].shots.every((x) => x.tag === null && !x.must)).toBe(true);
	});
	it('keeps a number that is part of the words', () => {
		expect(texts('2 shots of the kids\n1.5 second pause')).toEqual([
			'2 shots of the kids',
			'1.5 second pause'
		]);
	});
	it('reads an empty brief as nothing, and CRLF like LF', () => {
		expect(parseShotList('')).toEqual([]);
		expect(parseShotList('  \n\n')).toEqual([]);
		expect(texts('a\r\nb')).toEqual(['a', 'b']);
	});
});

describe('tags and must-haves', () => {
	it('reads Photo, Video, Both and Detail in any case', () => {
		const s = allShots(parseShotList('photo: a\nVIDEO: b\nBoth : c\nDetail:d'));
		expect(s.map((x) => [x.tag, x.text])).toEqual([
			['photo', 'a'],
			['video', 'b'],
			['both', 'c'],
			['detail', 'd']
		]);
	});
	it('marks a must-have with a leading ! before or after the tag', () => {
		const s = allShots(
			parseShotList('! Photo: The candles\nVideo: ! The carol\n!Both: Kids\n! Plain')
		);
		expect(s.map((x) => [x.tag, x.must, x.text])).toEqual([
			['photo', true, 'The candles'],
			['video', true, 'The carol'],
			['both', true, 'Kids'],
			[null, true, 'Plain']
		]);
	});
	it('does not make a tag of an ordinary word with a colon later in the line', () => {
		expect(allShots(parseShotList('Wide photo: the door'))[0].tag).toBeNull();
	});
	it('splits notes out of the words', () => {
		const shot = allShots(parseShotList('Photo: Choir (from the back) and [the organ]'))[0];
		expect(shot.parts).toEqual([
			{ text: 'Choir ', note: false },
			{ text: '(from the back)', note: true },
			{ text: ' and ', note: false },
			{ text: '[the organ]', note: true }
		]);
		expect(shot.text).toBe('Choir (from the back) and [the organ]');
		expect(splitNotes('open (bracket')).toEqual([{ text: 'open (bracket', note: false }]);
	});
});

describe('headings and times', () => {
	it('a line ending in a colon is a heading; later lines belong to it', () => {
		const s = parseShotList('Before the service:\nPhoto: Doors\nDuring:\nVideo: Carol');
		expect(s.map((x) => [x.heading, x.shots.length])).toEqual([
			['Before the service', 1],
			['During', 1]
		]);
	});
	it('shots before any heading make a first section with no heading', () => {
		const s = parseShotList('Wide\nLater:\nClose');
		expect(s[0].heading).toBeNull();
		expect(s[1].heading).toBe('Later');
	});
	it('pulls a time out of the heading', () => {
		const s = parseShotList('Fellowship 4:00:\nA\nCandlelight 5:30pm:\nB\nSending 7pm:\nC');
		expect(s.map((x) => [x.title, x.time?.label, x.time?.minutes])).toEqual([
			['Fellowship', '4:00', 16 * 60],
			['Candlelight', '5:30pm', 17 * 60 + 30],
			['Sending', '7pm', 19 * 60]
		]);
	});
	it('reads morning and afternoon times sensibly with no am or pm', () => {
		expect(headingTime('Early 9:30')?.time.minutes).toBe(9 * 60 + 30);
		expect(headingTime('Noon 12:15')?.time.minutes).toBe(12 * 60 + 15);
		expect(headingTime('Dinner 6:00')?.time.minutes).toBe(18 * 60);
		expect(headingTime('Doors 10am')?.time.minutes).toBe(10 * 60);
		expect(headingTime('Late 12am')?.time.minutes).toBe(0);
	});
	it('"Before 4pm" is a before-time and the lead-in stays in the label', () => {
		const t = headingTime('Before 4pm')!;
		expect(t.time).toEqual({ label: 'Before 4pm', minutes: 16 * 60, before: true });
		expect(t.title).toBe('');
		expect(headingTime('Set up at 3pm')!.time.before).toBe(false);
	});
	it('a heading with no time has none, and nonsense times are ignored', () => {
		expect(parseShotList('Wrap up:\nA')[0].time).toBeNull();
		expect(headingTime('Room 99:99')).toBeNull();
		expect(headingTime('13pm')).toBeNull();
	});
	it('a tagged line that happens to end in a colon is a shot, not a heading', () => {
		const s = parseShotList('Photo: The sign says:\nVideo:');
		expect(s[0].heading).toBeNull();
		expect(s[0].shots[0]).toMatchObject({ tag: 'photo', text: 'The sign says:' });
		expect(s[1].heading).toBe('Video');
	});
});

describe('keys', () => {
	it('are stable across reordering, and a reworded line gets a new one', () => {
		const a = allShots(parseShotList('Photo: Wide\nVideo: Carol'));
		const b = allShots(parseShotList('Video: Carol\nPhoto: Wide'));
		expect(b.map((x) => x.key)).toEqual([a[1].key, a[0].key]);
		const c = allShots(parseShotList('Photo: Wider'));
		expect(c[0].key).not.toBe(a[0].key);
	});
	it('ignore notes, case, punctuation and the star', () => {
		const a = allShots(parseShotList('Photo: The choir'))[0].key;
		expect(allShots(parseShotList('! photo: the choir!  (from the back)'))[0].key).toBe(a);
	});
	it('differ by tag, and a repeat gets a suffix so every key in a list is unique', () => {
		const s = allShots(parseShotList('Photo: Door\nVideo: Door\nPhoto: Door'));
		expect(new Set(s.map((x) => x.key)).size).toBe(3);
		expect(s[2].key).toBe(`${s[0].key}-2`);
	});
});

describe('serializing', () => {
	const roundTrip = (brief: string) => {
		const first = parseShotList(brief);
		const text = serializeShotList(first);
		const again = parseShotList(text);
		expect(again).toEqual(first);
		expect(serializeShotList(again)).toBe(text);
		return text;
	};
	it('round-trips a full list, canonical text unchanged', () => {
		const text =
			'Fellowship 4:00:\n! Photo: Welcome table (wide)\nVideo: The carol\nDetail: Candles\n\nCandlelight 5:30pm:\nBoth: The kids\nPlain line';
		expect(roundTrip(text)).toBe(text);
	});
	it('round-trips old plain lists and mixed styles', () => {
		roundTrip('- a\n- b\n\n2. c');
		roundTrip('Doors:\n* Photo: x\n! y\nz:\nVideo: Before 4pm: stuff');
		roundTrip('Photo: wide:\n[note only]\n(and this)');
	});
	it('writes ! first, then the tag', () => {
		const [s] = parseShotList('Photo: ! Candles');
		expect(serializeShotList(parseShotList('Photo: ! Candles'))).toBe('! Photo: Candles');
		expect(s.shots[0].must).toBe(true);
	});
	it('keeps an empty heading while it is typed', () => {
		expect(serializeShotList(parseShotList('Soon:'))).toBe('Soon:');
	});
	it('keeps odd words: leading digits and dashes with no space', () => {
		roundTrip('-5 stops under\n3 candles');
	});
});

describe('filter, counts and clock', () => {
	const list = parseShotList(
		'Before 4pm:\nPhoto: A\nFellowship 4:00:\nVideo: B\nBoth: C\nDetail: D\nUntagged\nCandlelight 5:30:\nVideo: E'
	);
	it('hides a shot tagged for the other job', () => {
		expect(shotShows({ tag: 'photo' }, 'video')).toBe(false);
		expect(shotShows({ tag: 'video' }, 'photo')).toBe(false);
		expect(shotShows({ tag: 'both' }, 'video')).toBe(true);
		expect(shotShows({ tag: null }, 'photo')).toBe(true);
		expect(shotShows({ tag: 'video' }, 'all')).toBe(true);
	});
	it('counts what each filter shows', () => {
		expect(shotCounts(list)).toEqual({ all: 6, photo: 4, video: 5 });
		expect(hasJobTags(list)).toBe(true);
		expect(hasJobTags(parseShotList('a\nBoth: b'))).toBe(false);
	});
	it('finds the section for a clock time', () => {
		expect(sectionAt(list, '15:00')?.title).toBe('');
		expect(sectionAt(list, '15:00')?.time?.label).toBe('Before 4pm');
		expect(sectionAt(list, '16:10')?.title).toBe('Fellowship');
		expect(sectionAt(list, '17:30')?.title).toBe('Candlelight');
		expect(sectionAt(list, 22 * 60)?.title).toBe('Candlelight');
		expect(sectionAt(parseShotList('A\nNo times:\nB'), '12:00')).toBeNull();
		expect(sectionAt(parseShotList('Late 9pm:\nA'), '12:00')).toBeNull();
		expect(sectionAt(list, 'soon')).toBeNull();
	});
});

describe('search words', () => {
	it('are plain: headings and shot words, no tags, stars or brackets', () => {
		expect(shotListWords('Fellowship 4:00:\n! Photo: Welcome (wide)\n- Choir')).toEqual([
			'Fellowship 4:00',
			'Welcome wide',
			'Choir'
		]);
	});
});

describe('situations', () => {
	it('keeps known keys once, in the list order', () => {
		expect(cleanSituations('food, low-light,nope,food')).toEqual(['low-light', 'food']);
		expect(cleanSituations(['candlelight', 'stage'])).toEqual(['candlelight', 'stage']);
		expect(cleanSituations(undefined)).toEqual([]);
		expect(cleanSituations(' CANDIDS ')).toEqual(['candids']);
	});
});

describe('how far a list has got', () => {
	it('counts the lines on the list now, never a tick for a line that was reworded', () => {
		const brief = 'Photo: Wide\nVideo: Carol';
		const [a] = allShots(parseShotList(brief));
		expect(shotProgress(brief, { [a.key]: 1, gone: 1 })).toEqual({ got: 1, total: 2 });
	});
	it('says it in words', () => {
		expect(progressWords({ got: 0, total: 24 })).toBe('None yet, 24 to go');
		expect(progressWords({ got: 8, total: 24 })).toBe('8 of 24 got');
		expect(progressWords({ got: 24, total: 24 })).toBe('All 24 got');
	});
});
