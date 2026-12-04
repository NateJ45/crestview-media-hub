// Booth dim keeps AA: every text token on every surface it sits on, read from app.css.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/app.css', 'utf8').replace(/\r\n/g, '\n');
// The live pages wear the hub look, so booth dim is scoped to it and sits after its dark rules.
const block =
	/:root\[data-look='app'\]\[data-booth='dim'\] \{\n([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
const token = (name: string) => {
	const m = new RegExp(`--${name}:\\s*(#[0-9a-f]{6});`).exec(block);
	if (!m) throw new Error(`no --${name} in booth dim`);
	return m[1];
};

const luminance = (hex: string) => {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const c = parseInt(hex.slice(i, i + 2), 16) / 255;
		return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
};

describe('booth dim tokens', () => {
	it('keeps text at AA on every surface', () => {
		for (const ink of ['ink', 'ink2', 'ink3', 'acc'])
			for (const surface of ['bg', 'sf', 'sf2'])
				expect(contrast(token(ink), token(surface)), `${ink} on ${surface}`).toBeGreaterThanOrEqual(
					4.5
				);
		expect(contrast(token('faceink'), token('face'))).toBeGreaterThanOrEqual(4.5);
		expect(contrast(token('btnink'), token('acc'))).toBeGreaterThanOrEqual(4.5);
	});

	it('keeps the label bars readable', () => {
		for (const bar of ['k-song', 'k-read', 'k-word', 'k-talk'])
			expect(contrast(token('kink'), token(bar)), bar).toBeGreaterThanOrEqual(4.5);
	});

	it('comes after the hub look, so its dark rules never outrank it', () => {
		expect(css.indexOf(":root[data-look='app'][data-booth='dim']")).toBeGreaterThan(
			css.indexOf('/* theme:app-dark-end */')
		);
	});

	it('is never a red theme', () => {
		for (const name of ['bg', 'sf', 'sf2', 'chrome', 'face']) {
			const hex = token(name);
			expect(parseInt(hex.slice(1, 3), 16)).toBeLessThanOrEqual(parseInt(hex.slice(5, 7), 16));
		}
	});
});
