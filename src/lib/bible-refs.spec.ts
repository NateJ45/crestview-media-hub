import { describe, expect, it } from 'vitest';
import { bibleRefs, refKey, refLabel } from './bible-refs';

const labels = (t: string) => bibleRefs(t).map(refLabel);

describe('bibleRefs', () => {
	it('finds a verse, a range and a chapter', () => {
		expect(labels('Read John 3:16 today')).toEqual(['John 3:16']);
		expect(labels('Romans 8:28-30')).toEqual(['Romans 8:28-30']);
		expect(labels('Psalm 23')).toEqual(['Psalm 23']);
		expect(labels('Ps 23.')).toEqual(['Psalm 23']);
	});
	it('reads abbreviations and numbered books', () => {
		expect(labels('1 Cor 13:4-7')).toEqual(['1 Corinthians 13:4-7']);
		expect(labels('1Cor 13:4')).toEqual(['1 Corinthians 13:4']);
		expect(labels('2 Tim. 3:16')).toEqual(['2 Timothy 3:16']);
		expect(labels('Matt 5:3')).toEqual(['Matthew 5:3']);
		expect(labels('1 John 4:8 and John 1:1')).toEqual(['1 John 4:8', 'John 1:1']);
		expect(labels('Song of Songs 2:1')).toEqual(['Song of Songs 2:1']);
		expect(labels('Song of Solomon 2:1')).toEqual(['Song of Songs 2:1']);
		expect(labels('Psalms 90:17')).toEqual(['Psalm 90:17']);
	});
	it('reads en-dash ranges and vv', () => {
		expect(labels('Romans 8:28\u201330')).toEqual(['Romans 8:28-30']);
		expect(labels('Romans 8 vv. 28-30')).toEqual(['Romans 8:28-30']);
		expect(labels('Romans 8, vv 28')).toEqual(['Romans 8:28']);
	});
	it('gives positions and the words as typed', () => {
		const [r] = bibleRefs('See Ps 23:1 now');
		expect(r).toMatchObject({
			book: 'Psalm',
			chapter: 23,
			verseFrom: 1,
			text: 'Ps 23:1',
			start: 4
		});
		expect('See Ps 23:1 now'.slice(r.start, r.end)).toBe('Ps 23:1');
	});
	it('ignores false positives', () => {
		expect(labels('Mark 5 minutes late')).toEqual([]);
		expect(labels('Call John 3 times')).toEqual([]);
		expect(labels('Job 5 people came')).toEqual([]);
		expect(labels('Remarkable 5:3')).toEqual([]);
		expect(labels('Johnson 3:16')).toEqual([]);
		expect(labels('Acts 999')).toEqual([]);
		expect(labels('Hezekiah 4:2')).toEqual([]);
		expect(labels('')).toEqual([]);
	});
	it('drops a backwards range end and caps at five', () => {
		expect(bibleRefs('John 3:16-10')[0].verseTo).toBeUndefined();
		expect(bibleRefs('John 1:1, John 1:2, John 1:3, John 1:4, John 1:5, John 1:6')).toHaveLength(5);
	});
	it('makes the API passage id and the cache label', () => {
		expect(refKey(bibleRefs('John 3:16')[0])).toBe('JHN.3.16');
		expect(refKey(bibleRefs('Colossians 3:23-24')[0])).toBe('COL.3.23-COL.3.24');
		expect(refKey(bibleRefs('Ps 23')[0])).toBe('PSA.23');
		expect(refLabel(bibleRefs('1 cor 13:4-7')[0])).toBe('1 Corinthians 13:4-7');
	});
});
