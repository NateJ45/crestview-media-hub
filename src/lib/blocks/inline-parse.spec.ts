// The inline reader is held to marked's own output (2026-12-11): marked stays a dependency of
// the guide editor, so it is the reference here, and public pages no longer load it.
import { Lexer, type Token } from 'marked';
import { describe, expect, it } from 'vitest';
import { inlineHrefs, isExternal, parseInline, safeHref, type InlineNode } from './inline-parse';

/** What inline.ts made of marked's tokens before 2026-12-11. */
function viaMarked(src: string): InlineNode[] {
	const convert = (tokens: Token[]): InlineNode[] => {
		const out: InlineNode[] = [];
		const push = (text: string) => {
			const last = out.at(-1);
			if (last?.kind === 'text') last.text += text;
			else if (text) out.push({ kind: 'text', text });
		};
		for (const t of tokens) {
			const kids = 'tokens' in t && Array.isArray(t.tokens) ? convert(t.tokens) : null;
			if ((t.type === 'strong' || t.type === 'em') && kids)
				out.push({ kind: t.type, children: kids });
			else if (t.type === 'link' && kids && safeHref(t.href))
				out.push({ kind: 'link', href: t.href, external: isExternal(t.href), children: kids });
			else if (kids && t.type !== 'text')
				for (const k of kids) k.kind === 'text' ? push(k.text) : out.push(k);
			else push('text' in t && typeof t.text === 'string' ? t.text : t.raw);
		}
		return out;
	};
	return convert(Lexer.lexInline(src));
}

function markedHrefs(src: string): string[] {
	const out: string[] = [];
	const walk = (tokens: Token[]) => {
		for (const t of tokens) {
			if (t.type === 'link') out.push(t.href);
			if ('tokens' in t && Array.isArray(t.tokens)) walk(t.tokens);
		}
	};
	walk(Lexer.lexInline(src));
	return out;
}

const CASES = [
	'',
	'plain words',
	'a *em* b',
	'**strong** and *em*',
	'_under_ and __dub__',
	'snake_case_word',
	'see https://example.com/x.',
	'(see https://example.com/a_(b))',
	'www.crestview.org now',
	'mail me@x.org, or them@y.co.uk.',
	'[a *b*](/x "t")',
	'[Join us](/#join) on Sunday',
	'[out](https://example.com)',
	'[bad](javascript:alert(1))',
	'[no tail] here',
	'[a [b] c](/d)',
	'<https://a.b>',
	'<me@x.org>',
	'`code &amp; <b>`',
	'`` a ` b ``',
	'a & b < c > d "q" \'s\'',
	'esc \\*not\\* \\\\ \\[x\\](y)',
	'~~del~~ ~one~ ~~~three~~~',
	'line\nnext',
	'two  \nbr',
	'<b>html</b> and <!-- note -->',
	'*a **b** c*',
	'***x***',
	'**a *b***',
	'*a **b***',
	'* not em *',
	'price 5*3*2',
	'__init__ and _a_b_',
	'**bold**text and *it*text',
	'"*quoted*" and (*paren*)',
	'Sundays, 9:30 *and* 11',
	"It's the **team's** job.",
	'Hey *you',
	'you* there',
	'**unclosed *em*',
	'x*y*z and x_y_z',
	'Café *déjà* vu, naïve _über_',
	'ends with *',
	'[**strong link**](/a) and *[em link](/b)*',
	'a ***b** c*',
	'a *b **c***',
	'*foo**bar**baz*',
	'*foo**bar*',
	'**foo*bar*baz**'
];

describe('the inline reader matches marked (2026-12-11)', () => {
	it.each(CASES)('reads %j the same', (src) => {
		expect(parseInline(src)).toEqual(viaMarked(src));
	});

	it('finds the same links for validation', () => {
		for (const src of CASES) expect(inlineHrefs(src)).toEqual(markedHrefs(src));
	});

	it('agrees on many random strings built from the characters that matter', () => {
		// The pieces real copy is made of. Bare addresses and emails squeezed against * or _ are
		// left out: marked reads emphasis twice there, and no copy on the hub does it (all 4,812 live
		// strings agreed on 2026-12-11).
		const bits = [
			'*',
			'**',
			'_',
			' ',
			'word',
			'é',
			'.',
			',',
			'!',
			'(',
			')',
			'[a](/x)',
			'[b *c*](https://d.org)',
			' https://b.co/x ',
			' m@n.io ',
			'\\*',
			'\n',
			"'",
			'"',
			'-'
		];
		let seed = 7;
		const rand = (n: number) => {
			seed = (seed * 1103515245 + 12345) % 2 ** 31;
			return seed % n;
		};
		const misses: string[] = [];
		for (let i = 0; i < 6000; i++) {
			let s = '';
			const len = 1 + rand(12);
			for (let j = 0; j < len; j++) s += bits[rand(bits.length)];
			if (JSON.stringify(parseInline(s)) !== JSON.stringify(viaMarked(s))) misses.push(s);
		}
		expect(misses.slice(0, 10)).toEqual([]);
	});
});
