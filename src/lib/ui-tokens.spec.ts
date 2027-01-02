import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	AREAS,
	areaOf,
	compare,
	definedTokens,
	formatBaseline,
	measureFile,
	parseCss,
	rawBreakpoints,
	rawValues,
	stripVars,
	totals,
	unknownTokens,
	wentDown
} from '../../scripts/ui-tokens-lib.mjs';

const kinds = (prop: string, value: string) => rawValues(prop, value).map((h) => h.kind);

describe('ui tokens: which values are raw', () => {
	it('wants a token for weight, line height and tracking', () => {
		expect(kinds('font-weight', '700')).toEqual(['weight']);
		expect(kinds('font-weight', 'var(--w-bold)')).toEqual([]);
		expect(kinds('font-weight', 'inherit')).toEqual([]);
		expect(kinds('line-height', '1.3')).toEqual(['lineHeight']);
		expect(kinds('line-height', 'var(--lh-snug)')).toEqual([]);
		expect(kinds('line-height', 'normal')).toEqual([]);
		expect(kinds('letter-spacing', '-0.02em')).toEqual(['tracking']);
		expect(kinds('letter-spacing', 'normal')).toEqual([]);
		expect(kinds('letter-spacing', '0')).toEqual([]);
	});
	it('lets relative font sizes through and flags px and rem', () => {
		expect(kinds('font-size', '17px')).toEqual(['fontSize']);
		expect(kinds('font-size', 'clamp(1rem, 2vw, 1.5rem)')).toEqual(['fontSize']);
		expect(kinds('font-size', 'var(--t-sm)')).toEqual([]);
		expect(kinds('font-size', '0.9em')).toEqual([]);
		expect(kinds('font-size', '0')).toEqual([]);
	});
	it('counts each raw length in a spacing shorthand, but not 0, 1px, em or %', () => {
		expect(rawValues('padding', '6px 10px').map((h) => h.value)).toEqual(['6px', '10px']);
		expect(kinds('margin', '0 -1px 1px auto')).toEqual([]);
		expect(kinds('gap', '0.5em')).toEqual([]);
		expect(kinds('left', '50%')).toEqual([]);
		expect(kinds('padding', 'var(--s-2) var(--s-3)')).toEqual([]);
		expect(kinds('padding', 'calc(var(--s-2) + 2px)')).toEqual(['space']);
		expect(kinds('padding-bottom', 'env(safe-area-inset-bottom, 0px)')).toEqual([]);
		expect(kinds('width', '240px')).toEqual([]);
	});
	it('flags raw radii, keeps 50% and tokens', () => {
		expect(kinds('border-radius', '6px')).toEqual(['radius']);
		expect(kinds('border-top-left-radius', '999px')).toEqual(['radius']);
		expect(kinds('border-radius', '50%')).toEqual([]);
		expect(kinds('border-radius', 'var(--r-xs) 0 0 var(--r-xs)')).toEqual([]);
	});
	it('takes shadows from tokens, and lets a stripe in a token colour through', () => {
		expect(kinds('box-shadow', 'inset 0 0 0 1px var(--ln)')).toEqual(['shadow']);
		expect(kinds('box-shadow', 'var(--ring)')).toEqual([]);
		expect(kinds('box-shadow', 'var(--ring-acc), var(--e-2)')).toEqual([]);
		expect(kinds('box-shadow', 'inset 0 0 0 var(--ring-w-2) var(--c)')).toEqual([]);
		expect(
			kinds('box-shadow', '0 0 0 var(--ring-w-1) color-mix(in srgb, var(--c) 30%, transparent)')
		).toEqual([]);
		expect(kinds('box-shadow', '0 0 0 var(--ring-w-1) rgba(0, 0, 0, 0.2)')).toEqual(['shadow']);
		expect(kinds('box-shadow', 'none')).toEqual([]);
		expect(kinds('box-shadow', 'inset 3px 0 0 var(--sky)')).toEqual([]);
		expect(kinds('box-shadow', '0 2px 8px rgba(0, 0, 0, 0.2)')).toEqual(['shadow']);
	});
	it('wants duration tokens, except zero and an ambient loop of a second or more', () => {
		expect(kinds('transition', 'opacity 200ms ease')).toEqual(['duration']);
		expect(kinds('transition', 'opacity var(--dur-2) var(--ease-out)')).toEqual([]);
		expect(kinds('transition-duration', '0.01ms')).toEqual([]);
		expect(kinds('animation', 'spin 2.4s linear infinite')).toEqual([]);
		expect(kinds('transition', 'opacity 1s')).toEqual(['duration']);
		expect(kinds('animation', 'pop 0.3s, drift 4s infinite')).toEqual(['duration']);
	});
	it('keeps local layers raw and wants a name for the rest', () => {
		for (const v of ['-1', '0', '1', '3', 'auto', 'var(--z-toast)', 'calc(var(--z-top) + 1)'])
			expect(kinds('z-index', v)).toEqual([]);
		for (const v of ['4', '50', '-2']) expect(kinds('z-index', v)).toEqual(['zIndex']);
	});
	it('flags colour literals, not tokens or mixes of tokens', () => {
		expect(kinds('color', '#fff')).toEqual(['color']);
		expect(kinds('background', 'rgba(0, 0, 0, 0.4)')).toEqual(['color']);
		expect(kinds('border', '1px solid white')).toEqual(['color']);
		expect(kinds('color', 'var(--white)')).toEqual([]);
		expect(kinds('background', 'color-mix(in srgb, var(--black) 40%, transparent)')).toEqual([]);
		expect(kinds('color', 'currentColor')).toEqual([]);
		expect(kinds('white-space', 'nowrap')).toEqual([]);
		expect(kinds('mask-image', 'linear-gradient(#000, transparent)')).toEqual([]);
	});
	it('never counts a custom property definition', () => {
		expect(kinds('--knob', '#c8102e')).toEqual([]);
		expect(kinds('--pad', '7px')).toEqual([]);
	});
	it('strips var() with its fallback', () => {
		expect(stripVars('var(--a, calc(2px + var(--b))) 4px')).toBe('VAR 4px');
	});
});

describe('ui tokens: breakpoints', () => {
	const values = (p: string) => rawBreakpoints(p).map((h) => h.value);
	it('accepts the set and the .98 max forms', () => {
		expect(values('@media (min-width: 1024px)')).toEqual([]);
		expect(values('@media (max-width: 719.98px)')).toEqual([]);
		expect(values('@media (min-width: 640px) and (max-width: 1023.98px)')).toEqual([]);
		expect(values('@media (width >= 1280px)')).toEqual([]);
		expect(values('@media (width < 720px)')).toEqual([]);
	});
	it('flags every other width', () => {
		expect(values('@media (min-width: 768px)')).toEqual(['min-width: 768px']);
		expect(values('@media (max-width: 719px)')).toEqual(['max-width: 719px']);
		expect(values('@media (max-width: 640px)')).toEqual(['max-width: 640px']);
		expect(values('@media (min-width: 48em)')).toEqual(['min-width: 48em']);
		expect(values('@container (min-width: 300px)')).toEqual([]);
		expect(values('@media (prefers-reduced-motion: reduce)')).toEqual([]);
	});
});

const sample = `<script>let a = 'font-weight: 700';</script>
<p style="color: #fff">x</p>
<style>
	.a {
		font-weight: 700;
		padding: 6px var(--s-2);
		content: '; } {';
	}
	.b {
		border-radius: 5px; /* raw-ok: matches the drawn fader cap */
		color: var(--ink);
	}
	@media (max-width: 719px) {
		.a {
			z-index: 12;
		}
	}
	@media print {
		.a {
			font-weight: 900;
			margin: 13px;
		}
	}
	@font-face {
		font-weight: 400 700;
	}
</style>
`;

describe('ui tokens: a file', () => {
	it('reads only the style block, with line numbers', () => {
		const m = measureFile('src/lib/components/ui/X.svelte', sample);
		expect(m.counts).toEqual({ weight: 1, space: 1, zIndex: 1, breakpoint: 1 });
		expect(m.hits.find((h) => h.kind === 'weight')?.line).toBe(5);
		expect(m.hits.find((h) => h.kind === 'breakpoint')?.line).toBe(13);
	});
	it('counts a raw-ok line apart, with its reason', () => {
		const m = measureFile('src/lib/components/ui/X.svelte', sample);
		expect(m.allowed).toEqual([
			{ kind: 'radius', value: '5px', line: 10, reason: 'matches the drawn fader cap' }
		]);
	});
	it('reads a .css file whole and keeps strings and brackets together', () => {
		const css = `.a { background: url("data:image/svg+xml;utf8,<svg fill='#fff'/>"); margin: 7px }`;
		const { decls } = parseCss(css);
		expect(decls.map((d) => d.prop)).toEqual(['background', 'margin']);
		expect(measureFile('src/x.css', css).counts).toEqual({ space: 1 });
	});
});

describe('ui tokens: the ratchet', () => {
	const baseline = { 'a.svelte': { weight: 2, space: 3 } };
	it('holds when nothing rose', () => {
		expect(compare({ 'a.svelte': { weight: 2, space: 1 } }, baseline)).toEqual([]);
		expect(compare({}, baseline)).toEqual([]);
	});
	it('fails when a kind rose, a new kind appeared, or a new file is not at zero', () => {
		expect(compare({ 'a.svelte': { weight: 3 } }, baseline)).toEqual(['a.svelte: weight 2 -> 3']);
		expect(compare({ 'a.svelte': { radius: 1 } }, baseline)).toEqual(['a.svelte: radius 0 -> 1']);
		expect(compare({ 'b.svelte': { color: 1 } }, baseline)).toEqual(['b.svelte: color 0 -> 1']);
	});
	it('a fall in one file never pays for a rise in another', () => {
		const now = { 'a.svelte': { weight: 0 }, 'b.svelte': { weight: 1 } };
		expect(compare(now, baseline)).toHaveLength(1);
	});
	it('knows when the baseline can be lowered', () => {
		expect(wentDown({ 'a.svelte': { weight: 2, space: 3 } }, baseline)).toBe(false);
		expect(wentDown({ 'a.svelte': { weight: 2, space: 2 } }, baseline)).toBe(true);
		expect(wentDown({}, baseline)).toBe(true);
	});
	it('writes one line per file and round-trips', () => {
		const now = { 'b.svelte': { space: 1 }, 'a.svelte': { color: 2, weight: 1 }, 'c.svelte': {} };
		const text = formatBaseline(now);
		expect(text.split('\n')).toHaveLength(5);
		expect(JSON.parse(text)).toEqual({
			'a.svelte': { weight: 1, color: 2 },
			'b.svelte': now['b.svelte']
		});
		expect(formatBaseline({})).toBe('{}\n');
		expect(totals(now).weight).toBe(1);
	});
});

describe('ui tokens: names', () => {
	const known = definedTokens(
		`<i style:--own={1} style="--inline: 2"></i><style>.a { --r-sm: 10px }</style>
		node.style.setProperty('--set', x); const box = { '--keyed': 1 };`
	);
	it('finds a token wherever it is given a value', () => {
		expect([...known].sort()).toEqual(['--inline', '--keyed', '--own', '--r-sm', '--set']);
	});
	it('names the one nobody defines, with its line, and lets a fallback through', () => {
		const css =
			'.a {\n\tborder-radius: var(--r-md);\n\tcolor: var(--nope, red);\n\tgap: var(--own);\n}';
		expect(unknownTokens(css, known)).toEqual([{ name: '--r-md', line: 2 }]);
	});
});

describe('ui tokens: areas', () => {
	it('puts each folder in one area', () => {
		expect(areaOf('src/app.css')).toBe('kit');
		expect(areaOf('src/lib/components/AppShell.svelte')).toBe('kit');
		expect(areaOf('src/lib/components/ui/Card.svelte')).toBe('kit');
		expect(areaOf('src/lib/components/frame/FrameRail.svelte')).toBe('kit');
		expect(areaOf('src/lib/editor/rich/Bubble.svelte')).toBe('kit');
		expect(areaOf('src/lib/components/blocks/parts/HeroPhoto.svelte')).toBe('public');
		expect(areaOf('src/routes/(public)/sign-in/+page.svelte')).toBe('public');
		expect(areaOf('src/lib/components/team/SundayBridge.svelte')).toBe('team');
		expect(areaOf('src/routes/(team)/my/+page.svelte')).toBe('team');
		expect(areaOf('src/routes/(team)/my/learn/desk/+page.svelte')).toBe('academy');
		expect(areaOf('src/lib/components/desk/Desk3D.svelte')).toBe('academy');
		expect(areaOf('src/routes/(admin)/admin/+page.svelte')).toBe('admin');
		expect(areaOf('src/lib/components/somewhere-new/X.svelte')).toBeNull();
	});
	it('gives every styled file in the repo an area', () => {
		const root = join(import.meta.dirname, '..', '..');
		const homeless: string[] = [];
		const walk = (dir: string) => {
			for (const e of readdirSync(dir, { withFileTypes: true })) {
				const p = join(dir, e.name);
				if (e.isDirectory()) walk(p);
				else if (/\.(svelte|css)$/.test(e.name)) {
					const rel = relative(root, p).split(sep).join('/');
					if (!e.name.endsWith('.css') && !readFileSync(p, 'utf8').includes('<style')) continue;
					if (!areaOf(rel)) homeless.push(rel);
				}
			}
		};
		walk(join(root, 'src'));
		expect(homeless).toEqual([]);
		expect(AREAS).toHaveLength(5);
	});
});
