// Rewards are cosmetic and gated by level; a locked or unknown choice folds back to the default.
import { describe, expect, it } from 'vitest';
import {
	ACCENTS,
	FRAMES,
	accentColor,
	accentUnlocked,
	effectiveReward,
	frameUnlocked
} from './rewards.js';

describe('rewards', () => {
	it('unlocks accents and frames by level', () => {
		expect(accentUnlocked('', 1)).toBe(true);
		expect(accentUnlocked('sound', 1)).toBe(false);
		expect(accentUnlocked('sound', 2)).toBe(true);
		expect(accentUnlocked('video', 6)).toBe(false);
		expect(accentUnlocked('video', 7)).toBe(true);
		expect(frameUnlocked('double', 4)).toBe(false);
		expect(frameUnlocked('double', 5)).toBe(true);
		expect(ACCENTS.length).toBeGreaterThanOrEqual(5);
		expect(FRAMES.some((f) => f.id === 'none')).toBe(true);
	});

	it('folds anything locked, unknown or missing back to the default', () => {
		expect(effectiveReward(null, 1)).toEqual({ accent: '', frame: 'segments' });
		expect(effectiveReward({ accent: 'video', frame: 'double' }, 2)).toEqual({
			accent: '',
			frame: 'segments'
		});
		expect(effectiveReward({ accent: 'pp', frame: 'double' }, 6)).toEqual({
			accent: 'pp',
			frame: 'double'
		});
		expect(effectiveReward({ accent: 'nope', frame: 7 }, 10)).toEqual({
			accent: '',
			frame: 'segments'
		});
	});

	it('paints with tokens only', () => {
		expect(accentColor('', 1)).toBe('var(--game-slate)');
		expect(accentColor('', 9)).toBe('var(--game-gold)');
		expect(accentColor('stream', 5)).toBe('var(--stream)');
		for (const a of ACCENTS) expect(a.token).not.toMatch(/#|rgb/);
	});
});
