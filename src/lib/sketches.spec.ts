import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { JOB_SKETCH, SKETCHES, sketchUrl } from './sketches';
import { smallSketchUrl } from './sketches-small';

const dir = 'src/lib/assets/sketch/';
const cuts = ['light', 'dark', 'light-small', 'dark-small'];
const wanted = SKETCHES.flatMap((n) => cuts.map((c) => `${n}-${c}.svg`));

describe('the hub drawings', () => {
	it('has every drawing in both themes and both sizes, and nothing else', () => {
		expect(readdirSync(dir).sort()).toEqual([...wanted].sort());
	});
	it('keeps each file plain and small', () => {
		for (const f of wanted.filter((f) => existsSync(dir + f))) {
			const svg = readFileSync(dir + f, 'utf8');
			expect(statSync(dir + f).size, f).toBeLessThan(15_000);
			expect(svg, f).toContain('viewBox="0 0 120 120"');
			expect(svg, f).not.toMatch(/<(script|style|text|image|foreignObject)\b|\son\w+=|href=/);
		}
	});
	it('gives every job its own drawing', () => {
		const used = Object.values(JOB_SKETCH);
		expect(new Set(used).size).toBe(used.length);
	});
	it('finds every drawing in both cuts', () => {
		for (const n of SKETCHES)
			for (const theme of ['light', 'dark'] as const) {
				expect(sketchUrl(n, theme)).toContain(`${n}-${theme}`);
				expect(sketchUrl(n, theme)).not.toContain('small');
				expect(smallSketchUrl(n, theme)).toContain(`${n}-${theme}-small`);
			}
	});
});
