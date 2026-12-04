import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { APP, darkBlocks, syncDark } from '../../scripts/theme-dark.mjs';
import { setTheme } from './theme';

const css = readFileSync(join(process.cwd(), 'src/app.css'), 'utf8');

describe('dark tokens in app.css', () => {
	it('the attribute rule and the system media rule hold identical declarations', () => {
		const { attr, system } = darkBlocks(css);
		expect(attr.length).toBeGreaterThan(40);
		expect(attr.some((l) => l.startsWith('--bg:'))).toBe(true);
		expect(system).toEqual(attr);
	});
	it('the hub look keeps its own identical pair, after the base pair', () => {
		const { attr, system } = darkBlocks(css, APP);
		expect(attr.some((l) => l.startsWith('--acc:'))).toBe(true);
		expect(system).toEqual(attr);
		expect(css.indexOf(APP.start)).toBeGreaterThan(css.indexOf('/* theme:dark-end */'));
	});
	it('has the media rule excluding an explicit light choice, and the attribute rule', () => {
		expect(css).toMatch(
			/@media \(prefers-color-scheme: dark\)\s*\{\s*:root:not\(\[data-theme='light'\]\)/
		);
		expect(css).toMatch(/:root\[data-theme='dark'\]\s*\{/);
	});
	it('syncDark is a no-op on a synced file and survives CRLF', () => {
		expect(syncDark(css)).toBe(css);
		const crlf = css.replace(/\r?\n/g, '\r\n');
		expect(darkBlocks(syncDark(crlf)).system).toEqual(darkBlocks(crlf).attr);
	});
});

// Only when a build exists (npm run build first): the shipped CSS must carry both rules.
const assets = join(process.cwd(), '.svelte-kit/output/client/_app/immutable/assets');
const built = existsSync(assets)
	? readdirSync(assets)
			.filter((f) => f.endsWith('.css'))
			.map((f) => readFileSync(join(assets, f), 'utf8'))
			.find((c) => /:root\[data-theme=["']?dark/.test(c))
	: undefined;

describe.skipIf(!built)('built client CSS', () => {
	it('keeps the system media rule and the attribute rule with the same --bg', () => {
		const c = built as string;
		expect(c).toMatch(
			/@media \(prefers-color-scheme:\s*dark\)\{:root:not\(\[data-theme=["']?light["']?\]\)\{/
		);
		expect(c.match(/--bg:#0c0e12/g)?.length).toBe(2);
		expect(c.match(/--bg:#121211/g)?.length).toBe(2);
	});
});

describe('setTheme', () => {
	afterEach(() => vi.unstubAllGlobals());
	function fakeDom() {
		const attrs = new Map<string, string>();
		const doc = {
			cookie: '',
			documentElement: {
				setAttribute: (k: string, v: string) => attrs.set(k, v),
				removeAttribute: (k: string) => attrs.delete(k),
				getAttribute: (k: string) => attrs.get(k) ?? null
			}
		};
		vi.stubGlobal('document', doc);
		return { attrs, doc };
	}
	it('system removes the attribute and expires the cookie', () => {
		const { attrs, doc } = fakeDom();
		setTheme('dark');
		expect(attrs.get('data-theme')).toBe('dark');
		expect(doc.cookie).toContain('theme=dark');
		setTheme('system');
		expect(attrs.has('data-theme')).toBe(false);
		expect(doc.cookie).toMatch(/theme=;.*Max-Age=0/);
	});
});
