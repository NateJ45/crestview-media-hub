// Team chat layout rules (pure): day lines, the "New" line and runs of one writer's messages.
import { describe, expect, it } from 'vitest';
import { dayWords, place, type ChatMessage } from './chat';

const msg = (
	id: number,
	who: string,
	at: string,
	over: Partial<ChatMessage> = {}
): ChatMessage => ({
	id,
	who,
	mine: who === 'Me',
	at,
	state: 'shown',
	body: `m${id}`,
	record: false,
	...over
});
const NOW = '2026-12-04T15:00:00Z';

describe('day words', () => {
	it('says Today, Yesterday, then the day, in church time', () => {
		expect(dayWords('2026-12-04T13:00:00Z', NOW)).toBe('Today');
		expect(dayWords('2026-12-03T20:00:00Z', NOW)).toBe('Yesterday');
		expect(dayWords('2026-12-01T20:00:00Z', NOW)).toBe('Tue, Dec 1');
		// 03:00 UTC is still the evening before in New York.
		expect(dayWords('2026-12-04T03:00:00Z', NOW)).toBe('Yesterday');
	});
});

describe('placing messages', () => {
	it('puts a day line before each new day and starts a run when the writer or the gap changes', () => {
		const p = place(
			[
				msg(1, 'Sam', '2026-12-03T15:00:00Z'),
				msg(2, 'Sam', '2026-12-03T15:02:00Z'),
				msg(3, 'Sam', '2026-12-03T15:30:00Z'),
				msg(4, 'Pat', '2026-12-04T14:00:00Z')
			],
			99,
			NOW
		);
		expect(p.map((x) => x.day)).toEqual(['Yesterday', null, null, 'Today']);
		expect(p.map((x) => x.startsRun)).toEqual([true, false, true, true]);
		expect(p.map((x) => x.endsRun)).toEqual([false, true, true, true]);
	});

	it('draws one New line, before the first unread message from someone else', () => {
		const p = place(
			[
				msg(1, 'Sam', '2026-12-04T14:00:00Z'),
				msg(2, 'Me', '2026-12-04T14:01:00Z'),
				msg(3, 'Sam', '2026-12-04T14:02:00Z'),
				msg(4, 'Sam', '2026-12-04T14:03:00Z')
			],
			1,
			NOW
		);
		expect(p.map((x) => x.isNew)).toEqual([false, false, true, false]);
		expect(place([msg(1, 'Sam', '2026-12-04T14:00:00Z')], 1, NOW)[0].isNew).toBe(false);
	});

	it('keeps a taken-down message out of a run', () => {
		const p = place(
			[
				msg(1, 'Sam', '2026-12-04T14:00:00Z'),
				msg(2, 'Sam', '2026-12-04T14:01:00Z', { state: 'down', body: '' })
			],
			9,
			NOW
		);
		expect(p[1].startsRun).toBe(true);
	});
});
