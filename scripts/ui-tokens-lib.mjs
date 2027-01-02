// Counting rules for the style token gate (scripts/ui-tokens.mjs). No dependencies, so CI can
// run it before anything else. It reads CSS (a .css file or the <style> blocks of a .svelte
// file) and counts declarations that use a raw value where docs/DESIGN.md "Tokens" wants a
// token. The counts are a ratchet: per file and per kind they may only go down.
//
// Exempt: custom property definitions (the tokens themselves, and a drawn simulator's named
// palette at the top of its component), anything inside `@media print`, and `@font-face`.
// A line that carries `/* raw-ok: reason */` is counted apart and listed by --report.

export const KINDS = [
	'weight',
	'lineHeight',
	'tracking',
	'fontSize',
	'space',
	'radius',
	'shadow',
	'duration',
	'zIndex',
	'color',
	'breakpoint'
];

export const AREAS = ['kit', 'public', 'team', 'admin', 'academy'];

/** Every custom property a file gives a value to: in CSS, in a `style:` directive or from script. */
export function definedTokens(source) {
	const names = new Set();
	for (const m of source.matchAll(/(--[\w-]+)["'`]?\s*:/g)) names.add(m[1]);
	for (const m of source.matchAll(/style:(--[\w-]+)/g)) names.add(m[1]);
	for (const m of source.matchAll(/["'`](--[\w-]+)["'`]/g)) names.add(m[1]);
	return names;
}

/**
 * `var(--x)` with no fallback where nobody gives `--x` a value. The browser then drops the whole
 * declaration without a word: a round corner comes out square, a divider never shows.
 */
export function unknownTokens(source, known) {
	const out = [];
	for (const m of source.matchAll(/var\(\s*(--[\w-]+)\s*\)/g))
		if (!known.has(m[1]))
			out.push({ name: m[1], line: source.slice(0, m.index).split('\n').length });
	return out;
}

/** The breakpoint set (min-width, px). A max-width is one of these minus 0.02px. */
export const BREAKPOINTS = [480, 640, 720, 1024, 1280];

// First match wins, so the Academy routes are taken before the team routes.
const AREA_RULES = [
	[
		'academy',
		/^src\/routes\/\(team\)\/my\/learn\//,
		/^src\/lib\/components\/(desk|panels|practice|stream|slides|trainers|game|courses|academy|academy-edit|training|learning)\//
	],
	[
		'kit',
		/^src\/app\.css$/,
		/^src\/lib\/components\/ui\//,
		/^src\/lib\/components\/[^/]+$/,
		/^src\/lib\/components\/frame\//,
		/^src\/lib\/editor\//,
		/^src\/routes\/[^/]+$/,
		/^src\/routes\/dev\//
	],
	[
		'public',
		/^src\/lib\/components\/(blocks|public|site|signin|go)\//,
		/^src\/routes\/\(public\)\//
	],
	[
		'team',
		/^src\/lib\/components\/(team|live|console|home|notices|profile|pwa|thanks|tours|gear|panic|events|requests|feedback|recap|chat|creative|captions|galleries|brand|faith|shoots|band|service|music|worship)\//,
		/^src\/routes\/\(team\)\//,
		/^src\/routes\/worship-team\//
	],
	[
		'admin',
		/^src\/lib\/components\/(admin|content|wiki|library|search|social|health|minors|schedule|reports|upkeep|switches)\//,
		/^src\/routes\/\(admin\)\//
	]
];

/** Which of the five baselines a file belongs to (forward slashes, from the repo root), or null. */
export function areaOf(path) {
	for (const [area, ...tests] of AREA_RULES) {
		if (tests.some((t) => t.test(path))) return area;
	}
	return null;
}

/** The CSS of a file as blocks with the line each one starts on (1-based). */
export function styleBlocks(path, source) {
	if (path.endsWith('.css')) return [{ css: source, line: 1 }];
	const blocks = [];
	for (const m of source.matchAll(/<style(\s[^>]*)?>([\s\S]*?)<\/style>/g)) {
		const before = source.slice(0, m.index + m[0].indexOf('>') + 1);
		blocks.push({ css: m[2], line: before.split('\n').length });
	}
	return blocks;
}

/**
 * A small CSS reader: declarations with the at-rules and selectors around them, the at-rule
 * preludes, and the raw-ok comments, each with its line. Strings and brackets are respected.
 */
export function parseCss(css, firstLine = 1) {
	const decls = [];
	const atRules = [];
	const rawOk = [];
	const stack = [];
	let buf = '';
	let bufLine = 0;
	let line = firstLine;
	let depth = 0;
	let quote = '';
	const flush = (endLine) => {
		const text = buf.trim();
		buf = '';
		if (!text || text.startsWith('@')) return;
		const colon = text.indexOf(':');
		if (colon < 1) return;
		decls.push({
			prop: text.slice(0, colon).trim().toLowerCase(),
			value: text
				.slice(colon + 1)
				.replace(/\s+/g, ' ')
				.replace(/\s*!important$/i, '')
				.trim(),
			line: bufLine,
			endLine,
			context: stack.slice()
		});
	};
	for (let i = 0; i < css.length; i++) {
		const c = css[i];
		if (c === '\n') line++;
		if (quote) {
			buf += c;
			if (c === '\\') buf += css[++i] ?? '';
			else if (c === quote) quote = '';
			continue;
		}
		if (c === '/' && css[i + 1] === '*') {
			const end = css.indexOf('*/', i + 2);
			const body = css.slice(i + 2, end < 0 ? css.length : end);
			const ok = body.match(/raw-ok:\s*([\s\S]*)/);
			if (ok) rawOk.push({ line, reason: ok[1].replace(/\s+/g, ' ').trim() });
			line += body.split('\n').length - 1;
			i = end < 0 ? css.length : end + 1;
			continue;
		}
		if (c === '"' || c === "'") {
			quote = c;
			buf += c;
			continue;
		}
		if (c === '(') depth++;
		else if (c === ')') depth = Math.max(0, depth - 1);
		if (depth === 0 && c === '{') {
			const prelude = buf.replace(/\s+/g, ' ').trim();
			if (prelude.startsWith('@')) atRules.push({ prelude, line: bufLine || line, endLine: line });
			stack.push(prelude);
			buf = '';
			continue;
		}
		if (depth === 0 && c === ';') {
			flush(line);
			continue;
		}
		if (depth === 0 && c === '}') {
			flush(line);
			stack.pop();
			continue;
		}
		if (!buf.trim() && c.trim()) bufLine = line;
		buf += c;
	}
	return { decls, atRules, rawOk };
}

/** `var(...)` and `env(...)` calls, fallbacks included, replaced by the word VAR. */
export function stripVars(value) {
	let out = '';
	for (let i = 0; i < value.length; i++) {
		const open = value.startsWith('var(', i) || value.startsWith('env(', i);
		if (!open || /[\w-]/.test(value[i - 1] ?? '')) {
			out += value[i];
			continue;
		}
		let depth = 0;
		let j = i + 3;
		for (; j < value.length; j++) {
			if (value[j] === '(') depth++;
			else if (value[j] === ')' && --depth === 0) break;
		}
		out += 'VAR';
		i = j;
	}
	return out;
}

function splitTop(value) {
	const parts = [];
	let depth = 0;
	let cur = '';
	for (const c of value) {
		if (c === '(') depth++;
		else if (c === ')') depth--;
		if (c === ',' && depth === 0) {
			parts.push(cur.trim());
			cur = '';
		} else cur += c;
	}
	if (cur.trim()) parts.push(cur.trim());
	return parts;
}

const WIDE = /^(inherit|initial|unset|revert|revert-layer)$/;
const LENGTH = /(?<![\w.#-])-?(?:\d+\.?\d*|\.\d+)(px|rem)\b/g;
const TIME = /(?<![\w.#-])(?:\d+\.?\d*|\.\d+)(ms|s)\b/g;
const SPACE_PROP =
	/^(margin|padding|gap|row-gap|column-gap|inset|top|right|bottom|left)(-(top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end))?$/;
const RADIUS_PROP = /^border(-(top|bottom|start|end)-(left|right|start|end))?-radius$/;
const COLOR_PROP =
	/^(color|background|background-color|background-image|border|border-color|border-(top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end)(-color)?|outline|outline-color|fill|stroke|text-shadow|text-decoration|text-decoration-color|caret-color|accent-color|column-rule|column-rule-color)$/;
const COLOR_LITERAL =
	/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(|(?<![\w-])(?:white|black)(?![\w-])/i;
const STRIPE =
	/^inset (?:-?(?:\d+\.?\d*|\.\d+)(?:px|rem|em)|0) (?:-?(?:\d+\.?\d*|\.\d+)(?:px|rem|em)|0) 0 (?:VAR|currentcolor)$/i;

// A ring: a width token and any colour, `[inset] 0 0 0 var(--ring-w-N) <colour>` (DESIGN.md "Rings").
const RING = /^(?:inset )?0 0 0 VAR (?:VAR|currentcolor|color-mix\(.*\))$/i;

/** Raw px and rem lengths in a value, as numbers of the unit they were written in. */
function lengths(value) {
	return [...stripVars(value).matchAll(LENGTH)].map((m) => ({
		text: m[0].replace(/^-/, ''),
		n: Math.abs(parseFloat(m[0])),
		unit: m[1]
	}));
}

/** The raw values one declaration holds: a list of { kind, value }. */
export function rawValues(prop, value) {
	if (prop.startsWith('--') || WIDE.test(value)) return [];
	const hasVar = /var\(--/.test(value);
	const hits = [];
	const one = (kind) => hits.push({ kind, value });
	if (prop === 'font-weight') {
		if (!hasVar) one('weight');
	} else if (prop === 'line-height') {
		if (!hasVar && value !== 'normal' && value !== '0') one('lineHeight');
	} else if (prop === 'letter-spacing') {
		if (!hasVar && value !== 'normal' && !/^0[a-z]*$/.test(value)) one('tracking');
	} else if (prop === 'font-size') {
		if (lengths(value).some((l) => l.n > 0)) one('fontSize');
	} else if (SPACE_PROP.test(prop)) {
		// 0 and a 1px hairline nudge are legal, and so are em, % and viewport units
		for (const l of lengths(value)) {
			if (l.n === 0 || (l.unit === 'px' && l.n <= 1)) continue;
			hits.push({ kind: 'space', value: l.text });
		}
	} else if (RADIUS_PROP.test(prop)) {
		for (const l of lengths(value)) if (l.n > 0) hits.push({ kind: 'radius', value: l.text });
	} else if (prop === 'box-shadow') {
		if (value !== 'none') {
			const ok = splitTop(value).every((part) => {
				const p = stripVars(part);
				return p === 'VAR' || STRIPE.test(p) || RING.test(p);
			});
			if (!ok) one('shadow');
		}
	} else if (/^(transition|animation)(-duration)?$/.test(prop)) {
		const loop = prop.startsWith('animation');
		for (const m of stripVars(value).matchAll(TIME)) {
			const ms = parseFloat(m[0]) * (m[1] === 's' ? 1000 : 1);
			// 0 and the 0.01ms reduced-motion idiom are legal; so is an ambient loop of 1s or more
			if (ms <= 1 || (loop && ms >= 1000)) continue;
			hits.push({ kind: 'duration', value: m[0] });
		}
	} else if (prop === 'z-index') {
		const local = /^-?\d+$/.test(value) && +value >= -1 && +value <= 3;
		if (!hasVar && value !== 'auto' && !local) one('zIndex');
	}
	if (COLOR_PROP.test(prop)) {
		// a colour inside a quoted string (a data: picture) is not a style value
		const lit = stripVars(value)
			.replace(/"[^"]*"|'[^']*'/g, '""')
			.match(COLOR_LITERAL);
		if (lit) hits.push({ kind: 'color', value: lit[0].toLowerCase().replace(/\($/, '()') });
	}
	return hits;
}

/** Width queries in an @media prelude that are not in the breakpoint set. */
export function rawBreakpoints(prelude) {
	if (!/^@media\b/i.test(prelude)) return [];
	const hits = [];
	const mins = BREAKPOINTS;
	const maxes = BREAKPOINTS.map((b) => +(b - 0.02).toFixed(2));
	const check = (side, n, unit, text) => {
		const legal = unit === 'px' && (side === 'min' ? mins : maxes).includes(n);
		if (!legal) hits.push({ kind: 'breakpoint', value: text.replace(/\s+/g, ' ') });
	};
	for (const m of prelude.matchAll(/(min|max)-width\s*:\s*([\d.]+)(px|em|rem)/gi))
		check(m[1].toLowerCase(), +m[2], m[3], `${m[1]}-width: ${m[2]}${m[3]}`);
	for (const m of prelude.matchAll(/(?<![\w-])width\s*(>=|<=|>|<)\s*([\d.]+)(px|em|rem)/gi))
		check(m[1] === '>=' || m[1] === '<' ? 'min' : 'max', +m[2], m[3], m[0]);
	return hits;
}

/**
 * Everything raw in one file: `counts` (per kind, raw-ok lines left out), `hits` (each raw
 * value with its line) and `allowed` (the raw-ok lines, with their reason).
 */
export function measureFile(path, source) {
	const counts = {};
	const hits = [];
	const allowed = [];
	const add = (found, from, to, okLines) => {
		const ok = okLines.find((o) => o.line >= from && o.line <= to);
		for (const h of found) {
			if (ok) allowed.push({ ...h, line: from, reason: ok.reason });
			else {
				hits.push({ ...h, line: from });
				counts[h.kind] = (counts[h.kind] ?? 0) + 1;
			}
		}
	};
	for (const block of styleBlocks(path, source)) {
		const { decls, atRules, rawOk } = parseCss(block.css, block.line);
		const skip = (context) =>
			context.some((p) => /^@font-face\b/i.test(p) || /^@media\b[^{]*\bprint\b/i.test(p));
		for (const d of decls) {
			if (skip(d.context)) continue;
			add(rawValues(d.prop, d.value), d.line, d.endLine, rawOk);
		}
		for (const a of atRules) {
			if (/\bprint\b/i.test(a.prelude)) continue;
			add(rawBreakpoints(a.prelude), a.line, a.endLine, rawOk);
		}
	}
	return { counts, hits, allowed };
}

/**
 * Problems when a file's count for a kind is above its baseline. A file that is not in the
 * baseline must be at zero. An empty list means the ratchet holds.
 */
export function compare(now, baseline) {
	const problems = [];
	for (const file of Object.keys(now).sort()) {
		for (const kind of KINDS) {
			const n = now[file][kind] ?? 0;
			const was = baseline[file]?.[kind] ?? 0;
			if (n > was) problems.push(`${file}: ${kind} ${was} -> ${n}`);
		}
	}
	return problems;
}

/** True when any count in `now` is below its baseline, or a baseline file has gone. */
export function wentDown(now, baseline) {
	for (const [file, kinds] of Object.entries(baseline)) {
		for (const [kind, was] of Object.entries(kinds)) {
			if ((now[file]?.[kind] ?? 0) < was) return true;
		}
	}
	return false;
}

/** The baseline text for one area: one line per file, files and kinds in a fixed order. */
export function formatBaseline(now) {
	const rows = Object.keys(now)
		.sort()
		.map((file) => {
			const kinds = KINDS.filter((k) => now[file][k]).map((k) => `"${k}": ${now[file][k]}`);
			return kinds.length ? `\t${JSON.stringify(file)}: { ${kinds.join(', ')} }` : null;
		})
		.filter(Boolean);
	return rows.length ? `{\n${rows.join(',\n')}\n}\n` : '{}\n';
}

/** Totals per kind over a `{ file: counts }` map. */
export function totals(now) {
	const sum = Object.fromEntries(KINDS.map((k) => [k, 0]));
	for (const kinds of Object.values(now)) for (const k of KINDS) sum[k] += kinds[k] ?? 0;
	return sum;
}
