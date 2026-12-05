// Chips, name colour, newcomers and the custom status rules (chat build B). Pure.
import { describe, expect, it } from 'vitest';
import { chipsFor, hueOf, isNewcomer, nameTone, topChip, NEW_DAYS } from './chat-roles.js';
import { cleanStatus, MAX_STATUS } from './chat-status.js';
import { tabTitle } from './chat-tab-title.js';

const job = (j: string, label: string, level: 'trained' | 'training', tone = 'sound') =>
	({ job: j, label, tone, level }) as never;

describe('role chips', () => {
	it('orders leader, team, trained jobs, learning jobs, then New', () => {
		const chips = chipsFor({
			leaderTags: ['AV leader'],
			teams: ['av', 'youth'],
			jobs: [job('stream', 'Stream', 'training', 'stream'), job('sound', 'Sound', 'trained')],
			isNew: true
		});
		expect(chips.map((c) => c.label)).toEqual([
			'AV leader',
			'AV',
			'Sound',
			'Stream, learning',
			'New'
		]);
	});

	it('fills trained jobs and outlines learning ones, with the word', () => {
		const chips = chipsFor({
			leaderTags: [],
			teams: [],
			jobs: [job('sound', 'Sound', 'trained'), job('stream', 'Stream', 'training', 'stream')],
			isNew: false
		});
		expect(chips[0].filled).toBe(true);
		expect(chips[1].filled).toBe(false);
		expect(chips[1].label).toMatch(/learning/);
	});

	it('leaves youth out of the chips', () => {
		const chips = chipsFor({ leaderTags: [], teams: ['youth'], jobs: [], isNew: false });
		expect(chips).toEqual([]);
	});

	it('colours a name by the top role and never red or green', () => {
		const chips = chipsFor({
			leaderTags: [],
			teams: [],
			jobs: [job('x', 'X', 'trained', 'red')],
			isNew: false
		});
		expect(nameTone(chips)).toBeNull();
		const lead = chipsFor({ leaderTags: ['Leader'], teams: [], jobs: [], isNew: false });
		expect(nameTone(lead)).toBe('acc');
		expect(hueOf('acc')).toBe('blue');
		expect(topChip(lead)?.kind).toBe('leader');
		expect(topChip([])).toBeNull();
	});

	it('calls someone New only inside the newcomer weeks', () => {
		const now = new Date('2026-12-05T12:00:00Z');
		const day = 86_400_000;
		expect(isNewcomer(new Date(now.getTime() - 3 * day).toISOString(), now)).toBe(true);
		expect(isNewcomer(new Date(now.getTime() - (NEW_DAYS + 1) * day).toISOString(), now)).toBe(
			false
		);
		expect(isNewcomer(null, now)).toBe(false);
		expect(isNewcomer('not a date', now)).toBe(false);
	});
});

describe('custom status', () => {
	it('keeps plain words and trims', () => {
		expect(cleanStatus('  Mixing   tonight ')).toEqual({ ok: true, status: 'Mixing tonight' });
		expect(cleanStatus('')).toEqual({ ok: true, status: '' });
	});

	it('refuses long words, links and dates', () => {
		expect(cleanStatus('x'.repeat(MAX_STATUS + 1)).ok).toBe(false);
		expect(cleanStatus('see https://example.com').ok).toBe(false);
		expect(cleanStatus('Away Dec 12').ok).toBe(false);
		expect(cleanStatus('back until 12/14').ok).toBe(false);
	});
});

describe('tab title', () => {
	it('puts the count in front and never stacks it', () => {
		expect(tabTitle('Home', 3)).toBe('(3) Home');
		expect(tabTitle('(3) Home', 0)).toBe('Home');
		expect(tabTitle('(3) Home', 5)).toBe('(5) Home');
		expect(tabTitle('Home', 250)).toBe('(99+) Home');
	});
});
