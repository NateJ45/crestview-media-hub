import { describe, expect, it } from 'vitest';
import { applyTextSizeToHtml, parseTextSize, textFromCookieHeader } from './text-size';

describe('parseTextSize', () => {
	it('accepts only large and compact; everything else is Standard', () => {
		expect(parseTextSize('large')).toBe('large');
		expect(parseTextSize('compact')).toBe('compact');
		for (const bad of [
			'standard',
			'Large',
			'Compact',
			' large',
			'large;x',
			'"><script>',
			'',
			null,
			undefined
		]) {
			expect(parseTextSize(bad)).toBeNull();
		}
	});
});

describe('textFromCookieHeader', () => {
	it('finds the size among other cookies', () => {
		expect(textFromCookieHeader('a=1; text=large; theme=dark')).toBe('large');
		expect(textFromCookieHeader('text=large')).toBe('large');
		expect(textFromCookieHeader('theme=dark; text=compact')).toBe('compact');
	});
	it('ignores look-alike names and bad values', () => {
		expect(textFromCookieHeader('mytext=large')).toBeNull();
		expect(textFromCookieHeader('text=huge')).toBeNull();
		expect(textFromCookieHeader('')).toBeNull();
		expect(textFromCookieHeader(null)).toBeNull();
	});
});

describe('applyTextSizeToHtml', () => {
	const PAGE = '<html lang="en"%text.attr%><head></head></html>';
	it('writes the attribute only for Large and Compact', () => {
		expect(applyTextSizeToHtml(PAGE, 'large')).toContain('<html lang="en" data-text="large">');
		expect(applyTextSizeToHtml(PAGE, 'compact')).toContain('<html lang="en" data-text="compact">');
		const standard = applyTextSizeToHtml(PAGE, null);
		expect(standard).toBe('<html lang="en"><head></head></html>');
		expect(standard).not.toContain('data-text');
	});
});
