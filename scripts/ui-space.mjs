// Spacing audit for the PUBLIC pages (docs/DESIGN.md "Spacing system and the spacing audit").
// Against a running LOCAL server:
//
//   npm run ui:space -- --url http://127.0.0.1:5393 [--only /,/learn] [--widths 390,1440] [--json] [--debug]
//
// --debug also prints the chain of sections the rhythm checks saw (kind, content and box edges).
//
// It loads home, /creative, /learn, /watch, /try and /sign-in at 320, 390, 768, 1024, 1440 and
// 1920 wide (plus 390 and 1440 again in Large text) and reports, per page and width:
//   rhythm   the space above and below a band's or panel's content, and between two sections on
//            the same background, against --pub-section (0.45x to 1.6x). A hero is skipped; a stage
//            (a screen tall, a staged story, a closing panel) is pushed taller by min-height or sticky
//            layout, so it only has to keep the least; room for the Dock at the foot and the corners
//            at the top is allowed. A block marked data-joined belongs to the next one (no gap check),
//            and a band on the same background right after it may start flush (the story carries on).
//   gutter   text or controls closer to the screen edge than the gutter; sections whose text does
//            not start on the page's left edge (--pub-gutter, centred in --pub-max); cards whose
//            box is off it; text inside an inset panel off the other panels' edge; panels off
//            --pub-panel-inset; the page scrolling sideways. Centred text and scrollers are exempt.
//   measure  paragraphs with lines longer than 80 characters
//   inset    text closer than 12px to the edge of its own filled, rounded box; a Card or panel
//            whose padding is not --pub-card-pad
//   pair     a heading to the lede under it that is not --pub-stack-1 (the next text must follow
//            with no picture or scroller in between); a SectionHeader to its content not --pub-stack-2
//   grid     the gaps between the cards or tiles of one grid or row differ by more than 1px
//   button   a button with less than 12px between its content and its edge
//   anchor   a section heading under a fixed control after landing on its #anchor
//   end      a control under the Dock at the very end of the page
//   target   controls under 44px on touch widths (layout size, so a panel mid-settle at 96% scale
//            is not read small), or two controls less than 8px apart (the rows of one list, such
//            as FAQ summaries, touch on purpose and are exempt)
//   steady   the send button of sign in and of Try a Sunday moving after the first paint, with a
//            stand-in for Cloudflare's robot check that asks for a press (the real one never runs
//            here) and a device that can use a face or fingerprint; or the check's box not showing
//            above the button once it is pressed
// Layout checks run with reduced motion (the plain layout, nothing staged); anchor, end and
// target run with motion on. Exit code 1 when there is any problem.
//
// Thresholds, and why they are what they are:
//   rhythm 0.45x to 1.6x of --pub-section: the tokens give 1x, 0.5x (--pub-section-tight) and a
//     few px of rounding; anything outside is a hand-written number. The cap is raised by --dock-clear
//     for the last section and by the corner height for the first.
//   gutter 16px under 480, 24px under 1024, 32px above: the least a person reads from the edge.
//   inset 12px: the smallest inner padding of any rounded box (small selectable tiles use 16px).
//   pair/grid 2px/1px: sub-pixel layout rounding only.
// Playwright is not a dependency of the app: it is taken from the project if installed, else the
// global install.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { join } from 'node:path';

// PW_TRACE_DIR=<folder>: keep a Playwright trace per browser context there (CI uploads it on failure).
const traceDir = process.env.PW_TRACE_DIR;

function playwright() {
	try {
		return createRequire(import.meta.url)('playwright');
	} catch {
		const root = execSync('npm root -g', { encoding: 'utf8' }).trim();
		return createRequire(join(root, 'x.js'))('playwright');
	}
}

const arg = (name) => {
	const i = process.argv.indexOf(`--${name}`);
	return i >= 0 ? process.argv[i + 1] : undefined;
};
const base = (arg('url') ?? '').replace(/\/$/, '');
const only = (arg('only') ?? '').split(',').filter(Boolean);
const asJson = process.argv.includes('--json');
const debug = process.argv.includes('--debug');
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) {
	console.error(
		'usage: npm run ui:space -- --url http://127.0.0.1:PORT [--only /,/learn] [--widths 390,1440] [--json] [--debug]'
	);
	process.exit(64);
}

const ROUTES = ['/', '/av', '/creative', '/worship', '/learn', '/watch', '/try', '/sign-in'].filter(
	(r) => !only.length || only.includes(r)
);
const onlyW = (arg('widths') ?? '').split(',').filter(Boolean).map(Number);
const WIDTHS = [
	[320, 640],
	[390, 844],
	[768, 1024],
	[1024, 768],
	[1440, 900],
	[1920, 1080]
].filter(([w]) => !onlyW.length || onlyW.includes(w));
/** Large text is run again at these widths (layout checks only). */
const LARGE = [390, 1440].filter((w) => !onlyW.length || onlyW.includes(w));
/** The least space text may keep from the screen edge at a width. */
const minGutter = (w) => (w < 480 ? 16 : w < 1024 ? 24 : 32);

/** Runs in the page: the layout checks (reduced motion, so nothing is staged). */
function layoutChecks({ gutter, debug }) {
	const out = [];
	const vw = innerWidth;
	const main = document.querySelector('main');
	if (!main) return [{ kind: 'page', what: 'no <main>' }];
	const mainR = main.getBoundingClientRect();
	const mainW = main.clientWidth;

	// ---- helpers
	const px = (expr) => {
		const t = document.createElement('div');
		t.style.cssText = `position:absolute;visibility:hidden;height:0;width:${expr}`;
		document.body.append(t);
		const w = t.getBoundingClientRect().width;
		t.remove();
		return w;
	};
	const T = {
		section: px('var(--pub-section)'),
		tight: px('var(--pub-section-tight)'),
		stack1: px('var(--pub-stack-1)'),
		stack2: px('var(--pub-stack-2)'),
		cardPad: px('var(--pub-card-pad)'),
		gutter: px('var(--pub-gutter)'),
		max: px('var(--pub-max)'),
		inset: px('var(--pub-panel-inset)'),
		dock: px('var(--dock-clear)'),
		topline: px('var(--topline-h)')
	};
	const lo = T.section * 0.45;
	const hi = T.section * 1.6;
	const edge = mainR.left + Math.max(0, (mainW - Math.min(T.max, mainW)) / 2) + T.gutter;
	const pageBg = getComputedStyle(
		document.querySelector('.shell') ?? document.body
	).backgroundColor;
	const clear = (c) => c === 'rgba(0, 0, 0, 0)' || c === 'transparent';
	const shown = (e) => {
		const s = getComputedStyle(e);
		if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) return false;
		const r = e.getBoundingClientRect();
		return r.width > 1 && r.height > 1;
	};
	const hiddenBy = (e) => {
		// visually hidden text (sr-only) and anything inside a closed <details> or an inert tree
		const s = getComputedStyle(e);
		if (s.clip === 'rect(0px, 0px, 0px, 0px)' || s.clipPath === 'inset(50%)') return true;
		if (e.closest('[inert], [aria-hidden="true"]')) return true;
		const d = e.closest('details:not([open])');
		return !!d && d !== e && !e.closest('summary');
	};
	const scrolls = (e) => {
		for (let p = e.parentElement; p && p !== main; p = p.parentElement) {
			const s = getComputedStyle(p);
			if (/(auto|scroll)/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1) return true;
		}
		return false;
	};
	const name = (e) =>
		(e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.classList[0] ? '.' + e.classList[0] : '')) +
		' "' +
		(e.innerText || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 32) +
		'"';
	const centred = (e, r, s) => {
		if (s.textAlign === 'center') return true;
		// (a box narrower than the text column and sitting in its middle; a full-column box is not)
		return (
			r.width < mainW - 2 * T.gutter - 8 &&
			Math.abs((r.left + r.right) / 2 - (mainR.left + mainW / 2)) < 2
		);
	};
	const TEXT =
		'h1,h2,h3,h4,p,li,label,summary,blockquote,figcaption,a,button,input,select,textarea,dt,dd';
	const MEDIA = 'img,video,picture,canvas,iframe';
	const inFlow = (e) => {
		const p = getComputedStyle(e).position;
		return p !== 'absolute' && p !== 'fixed';
	};
	/** A filled, rounded box (a card, tile or panel). */
	const boxy = (e) => {
		const s = getComputedStyle(e);
		return !clear(s.backgroundColor) && parseFloat(s.borderTopLeftRadius) >= 8;
	};
	const outerBox = (e, root) => {
		let found = null;
		for (let p = e.parentElement; p && p !== root && p !== main; p = p.parentElement)
			if (
				boxy(p) &&
				p.getBoundingClientRect().width > 120 &&
				!/^(A|BUTTON|LABEL|SUMMARY)$/.test(p.tagName)
			)
				found = p;
		return found;
	};
	const insideBox = (e, root) => {
		for (let p = e.parentElement; p && p !== root; p = p.parentElement) {
			if (
				boxy(p) &&
				p.getBoundingClientRect().width > 120 &&
				!/^(A|BUTTON|LABEL|SUMMARY)$/.test(p.tagName)
			)
				return p;
		}
		return null;
	};

	// ---- the chain of units down the page: bands and bleed blocks, and the blocks of each frame
	const rawUnits = [];
	for (const c of main.children) {
		if (!shown(c) && !c.matches('.page-wrap')) continue;
		if (c.matches('.page-wrap')) {
			const kids = [];
			const add = (k) => {
				// a `dash` grid or a `display: contents` wrapper is not a unit: its children are
				if (k.classList.contains('dash') || getComputedStyle(k).display === 'contents')
					for (const kk of k.children) add(kk);
				else kids.push(k);
			};
			for (const k of c.children) add(k);
			for (const k of kids) if (shown(k) && !hiddenBy(k)) rawUnits.push({ el: k, wrap: c });
		} else rawUnits.push({ el: c, wrap: null });
	}
	const units = [];
	for (const { el, wrap } of rawUnits) {
		const r = el.getBoundingClientRect();
		const s = getComputedStyle(el);
		// a band: a full-width fill, from its own background or a full-width pseudo-element
		let bandBg = null;
		// (a fill the colour of the page is no band: the hero and the cards of a frame sit on it)
		if (!clear(s.backgroundColor) && s.backgroundColor !== pageBg && r.width >= mainW - 1)
			bandBg = s.backgroundColor;
		for (const ps of ['::before', '::after']) {
			const p = getComputedStyle(el, ps);
			if (
				!bandBg &&
				p.content !== 'none' &&
				p.position === 'absolute' &&
				!clear(p.backgroundColor) &&
				p.backgroundColor !== pageBg &&
				parseFloat(p.width) >= mainW * 0.9 &&
				parseFloat(p.height) > 16
			)
				bandBg = p.backgroundColor;
		}
		// an inset panel: a big rounded fill inside the unit
		let panel = null;
		if (!bandBg) {
			const stack = [...el.children];
			for (let d = 0; d < 2 && stack.length && !panel; d++) {
				for (const k of stack.splice(0)) {
					const kr = k.getBoundingClientRect();
					if (
						boxy(k) &&
						parseFloat(getComputedStyle(k).borderTopLeftRadius) >= 16 &&
						kr.width >= mainW * 0.8
					) {
						panel = k;
						break;
					}
					stack.push(...k.children);
				}
			}
		}
		// a card: a filled, rounded box that is not full width
		const card = !bandBg && !panel && boxy(el) && r.width < mainW - 1;
		const kind = bandBg ? 'band' : panel ? 'panel' : card ? 'card' : 'plain';
		const root = panel ?? el;
		const items = [...root.querySelectorAll(TEXT + ',' + MEDIA)].filter(
			(e) => shown(e) && !hiddenBy(e) && inFlow(e)
		);
		if (!items.length) continue;
		const rects = items.map((e) => e.getBoundingClientRect());
		const content = {
			top: Math.min(...rects.map((q) => q.top)),
			bottom: Math.max(...rects.map((q) => q.bottom))
		};
		const boxR = (panel ?? el).getBoundingClientRect();
		const words = el.className + el.id + (panel?.className ?? '');
		// A hero is a screen of its own: no spacing check. A stage (a staged story, a closing panel, anything a
		// screen tall) is pushed taller by min-height or sticky layout, so it only has to keep the least.
		const hero = /hero|film/.test(words);
		const tall = boxR.height >= innerHeight * 0.85;
		const stage = hero || tall || /stage|story|staged|closing/.test(words);
		units.push({
			el,
			wrap,
			kind,
			root,
			stage,
			hero,
			items,
			content,
			box: { top: boxR.top, bottom: boxR.bottom },
			bg: bandBg ?? (kind === 'panel' ? getComputedStyle(panel).backgroundColor : pageBg),
			tall,
			joined:
				el.hasAttribute('data-joined') ||
				!!el.querySelector(':scope > [data-joined]') ||
				el.classList.contains('pub-fold')
		});
	}
	if (debug)
		units.forEach((u, i) =>
			out.push({
				kind: 'info',
				what: `${i} ${u.kind}${u.stage ? ' (stage)' : ''}${u.joined ? ' (joined)' : ''} ${name(u.el)} content ${Math.round(u.content.top)} to ${Math.round(u.content.bottom)}, box ${Math.round(u.box.top)} to ${Math.round(u.box.bottom)}`
			})
		);
	const foot = document.querySelector('.shell > footer, .shell > .foot');
	const footLine = foot?.querySelector('.inner')?.getBoundingClientRect().top ?? null;

	// ---- rhythm: the space inside each band or panel, and between sections on one background
	const last = units.length - 1;
	const cap = (u, v) => (u.stage ? Infinity : v);
	units.forEach((u, i) => {
		if (u.hero) return;
		const hiTop = i === 0 ? hi + T.topline + 56 : hi;
		const hiBottom = i === last ? hi + T.dock : hi;
		const carried = i > 0 && units[i - 1].joined && units[i - 1].bg === u.bg;
		if (u.kind === 'band' || u.kind === 'panel') {
			const padTop = Math.round(u.content.top - u.box.top);
			const padBottom = Math.round(u.box.bottom - u.content.bottom);
			if (!carried && (padTop < lo || padTop > cap(u, hiTop)))
				out.push({
					kind: 'rhythm',
					what: `${name(u.el)} space above its content is ${padTop}px (expected about ${Math.round(T.section)}px)`
				});
			if (padBottom < lo || padBottom > cap(u, hiBottom))
				out.push({
					kind: 'rhythm',
					what: `${name(u.el)} space below its content is ${padBottom}px (expected about ${Math.round(T.section)}px)`
				});
		}
	});
	for (let i = 0; i <= units.length; i++) {
		const a = units[i - 1];
		const b = units[i];
		// the page's top and bottom edges
		if (!a && b && !b.hero && (b.kind === 'plain' || b.kind === 'card')) {
			const pad = Math.round(b.content.top - mainR.top);
			if (pad < lo || pad > cap(b, hi + T.topline + 56))
				out.push({
					kind: 'rhythm',
					what: `${name(b.el)} starts ${pad}px below the top of the page`
				});
		}
		if (a && !b && footLine !== null && !a.hero && (a.kind === 'plain' || a.kind === 'card')) {
			const pad = Math.round(footLine - a.content.bottom);
			if (pad < lo || pad > cap(a, hi + T.dock))
				out.push({ kind: 'rhythm', what: `${name(a.el)} ends ${pad}px above the footer` });
		}
		if (!a || !b || a.hero || b.hero || a.joined) continue;
		if (a.bg === b.bg && a.kind !== 'panel' && b.kind !== 'panel') {
			// the same background: one gap, not two paddings added up
			const gap = Math.round(b.content.top - a.content.bottom);
			if (gap < lo || gap > (a.stage || b.stage ? Infinity : hi))
				out.push({
					kind: 'rhythm',
					what: `${name(a.el)} to ${name(b.el)} is ${gap}px apart on one background (expected ${Math.round(lo)} to ${Math.round(hi)}px)`
				});
		} else {
			// a change of background: the plain side's space is measured to the band's edge
			const aBand = a.kind === 'band' || a.kind === 'panel';
			const bBand = b.kind === 'band' || b.kind === 'panel';
			const boundary = aBand ? a.box.bottom : b.box.top;
			if (!aBand || !bBand) {
				const padA = Math.round(boundary - a.content.bottom);
				const padB = Math.round(b.content.top - boundary);
				if (!aBand && (padA < lo || padA > cap(a, hi)))
					out.push({
						kind: 'rhythm',
						what: `${name(a.el)} ends ${padA}px above the ${name(b.el)} band (expected about ${Math.round(T.section)}px)`
					});
				if (!bBand && (padB < lo || padB > cap(b, hi)))
					out.push({
						kind: 'rhythm',
						what: `${name(b.el)} starts ${padB}px below the ${name(a.el)} band (expected about ${Math.round(T.section)}px)`
					});
			}
		}
	}

	// ---- gutter: text off the screen edge; each unit's left edge; cards; panels
	const lefts = [];
	for (const u of units) {
		const texts = [...u.root.querySelectorAll(TEXT)].filter(
			(e) => shown(e) && !hiddenBy(e) && !scrolls(e)
		);
		let left = Infinity;
		let who = u.el;
		for (const e of texts) {
			const s = getComputedStyle(e);
			let r = e.getBoundingClientRect();
			if (r.width >= vw - 1) continue;
			if (s.position === 'fixed') continue;
			// a row's padding is its own (a fold row's summary runs past the gutter on purpose)
			if (e.tagName === 'SUMMARY')
				r = new DOMRect(
					r.left + parseFloat(s.paddingLeft),
					r.top,
					r.width - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight),
					r.height
				);
			if (!centred(e, r, s)) {
				if (r.left < gutter - 0.5 && r.right > 0)
					out.push({
						kind: 'gutter',
						what: `${name(e)} is ${Math.round(r.left)}px from the left edge (least ${gutter}px)`
					});
				if (r.right > vw - gutter + 0.5 && r.left < vw)
					out.push({
						kind: 'gutter',
						what: `${name(e)} is ${Math.round(vw - r.right)}px from the right edge (least ${gutter}px)`
					});
			}
			// line length
			if (e.tagName === 'P' && vw >= 768) {
				const fs = parseFloat(s.fontSize);
				const chars = r.width / (fs * 0.5);
				const lines = r.height / parseFloat(s.lineHeight || fs * 1.5);
				if (lines >= 2 && chars > 80)
					out.push({
						kind: 'measure',
						what: `${name(e)} runs about ${Math.round(chars)} characters a line (most 80)`
					});
			}
			// inside its own filled, rounded box
			const bx = insideBox(e, u.root.parentElement ?? u.root);
			if (bx) {
				const pr = bx.getBoundingClientRect();
				const inset = Math.min(
					r.left - pr.left,
					pr.right - r.right,
					r.top - pr.top,
					pr.bottom - r.bottom
				);
				if (inset < 11.5 && inset > -1 && e !== bx)
					out.push({
						kind: 'inset',
						what: `${name(e)} sits ${Math.round(inset)}px from the edge of its box (least 12px)`
					});
			}
			// the unit's own left edge: a nested card or tile counts by its box, not its text
			// (a link that is itself a big filled box, like the stream stage, counts by its box)
			const ob = outerBox(e, u.root) ?? (boxy(e) && r.width > 120 ? e : null);
			if ((!centred(e, r, s) || ob) && u.kind !== 'card') {
				const l = ob ? ob.getBoundingClientRect().left : r.left;
				if (l < left) {
					left = l;
					who = ob ?? e;
				}
			}
		}
		// a picture, player or box near the top of the unit starts its edge too (a text-free column has one)
		if (u.kind !== 'card')
			for (const k of u.root.querySelectorAll(':scope > *, :scope > * > *')) {
				if (!boxy(k) || !shown(k) || hiddenBy(k) || scrolls(k) || !inFlow(k)) continue;
				const kr = k.getBoundingClientRect();
				if (kr.width <= 120 || kr.width >= vw - 1 || kr.left >= left) continue;
				left = kr.left;
				who = k;
			}
		if (u.kind !== 'card')
			for (const m of u.items) {
				if (!m.matches(MEDIA) || scrolls(m)) continue;
				const mr = m.getBoundingClientRect();
				if (mr.width >= vw - 1) continue;
				const ob = outerBox(m, u.root);
				const l = ob ? ob.getBoundingClientRect().left : mr.left;
				if (l < left) {
					left = l;
					who = ob ?? m;
				}
			}
		if (u.kind === 'card') {
			const r = u.el.getBoundingClientRect();
			lefts.push([u, r.left, u.el]);
			const pl = parseFloat(getComputedStyle(u.el).paddingLeft);
			if (Math.abs(pl - T.cardPad) > 1)
				out.push({
					kind: 'inset',
					what: `${name(u.el)} has ${Math.round(pl)}px padding (--pub-card-pad is ${Math.round(T.cardPad)}px)`
				});
		} else if (left !== Infinity) lefts.push([u, left, who]);
		if (u.kind === 'panel') {
			const pr = u.root.getBoundingClientRect();
			if (Math.abs(pr.left - mainR.left - T.inset) > 1.5)
				out.push({
					kind: 'gutter',
					what: `${name(u.el)} panel is ${Math.round(pr.left - mainR.left)}px from the edge (--pub-panel-inset is ${Math.round(T.inset)}px)`
				});
		}
	}
	const panelLefts = lefts.filter(([u]) => u.kind === 'panel').map(([, l]) => Math.round(l));
	const panelMode = panelLefts.sort((a, b) => a - b)[Math.floor(panelLefts.length / 2)];
	for (const [u, l, who] of lefts) {
		if (u.kind === 'panel') {
			if (Math.abs(l - panelMode) > 1.5)
				out.push({
					kind: 'gutter',
					what: `${name(who)} (panel ${name(u.el)}) text starts at ${Math.round(l)}px, the other panels' at ${panelMode}px`
				});
		} else if (Math.abs(l - edge) > 2)
			out.push({
				kind: 'gutter',
				what: `${name(who)} (in ${name(u.el)}) starts at ${Math.round(l)}px, the page's left edge is ${Math.round(edge)}px`
			});
	}

	// ---- pair: heading to its lede, and a SectionHeader to its content
	const heads = [...main.querySelectorAll('h1,h2')].filter((h) => shown(h) && !hiddenBy(h));
	for (const h of heads) {
		const u = units.find((x) => x.el.contains(h));
		if (u?.stage || outerBox(h, main)) continue;
		const hr = h.getBoundingClientRect();
		const p = [...(h.closest('section,div,header') ?? main).querySelectorAll('p')].find((q) => {
			const qr = q.getBoundingClientRect();
			return q !== h && shown(q) && !hiddenBy(q) && qr.top >= hr.bottom - 1 && !h.contains(q);
		});
		if (!p) continue;
		const pr = p.getBoundingClientRect();
		// only a lede that follows with no picture, scroller or other text between
		const between = [
			...(h.closest('section,div') ?? main).querySelectorAll(TEXT + ',' + MEDIA)
		].some((e) => {
			if (e === h || e === p || h.contains(e) || p.contains(e) || !shown(e)) return false;
			const er = e.getBoundingClientRect();
			return er.top < pr.top - 1 && er.bottom > hr.bottom + 1;
		});
		if (between || pr.top - hr.bottom > 80) continue;
		const gap = Math.round(pr.top - hr.bottom);
		if (Math.abs(gap - T.stack1) > 2)
			out.push({
				kind: 'pair',
				what: `${name(h)} heading-to-text gap is ${gap}px (--pub-stack-1 is ${Math.round(T.stack1)}px)`
			});
	}
	for (const sh of main.querySelectorAll('.sh.display')) {
		if (!shown(sh) || hiddenBy(sh)) continue;
		const nx = sh.nextElementSibling;
		if (!nx || !shown(nx)) continue;
		const gap = Math.round(nx.getBoundingClientRect().top - sh.getBoundingClientRect().bottom);
		if (Math.abs(gap - T.stack2) > 2)
			out.push({
				kind: 'pair',
				what: `${name(sh.querySelector('h2,h3') ?? sh)} heading block to its content is ${gap}px (--pub-stack-2 is ${Math.round(T.stack2)}px)`
			});
	}

	// ---- grid: one gap between the cards or tiles of a grid or row
	for (const c of main.querySelectorAll('ul,ol,dl,div,section')) {
		const s = getComputedStyle(c);
		if (!/(grid|flex)/.test(s.display) || !shown(c) || hiddenBy(c)) continue;
		const kids = [...c.children].filter((k) => shown(k) && inFlow(k) && !hiddenBy(k));
		if (kids.length < 3) continue;
		const tileLike = kids.filter((k) => {
			const ks = getComputedStyle(k);
			return (
				/^(LI|ARTICLE|FIGURE|DETAILS)$/.test(k.tagName) ||
				!clear(ks.backgroundColor) ||
				ks.boxShadow !== 'none' ||
				k.matches('.cell,.tile,.job,.fact')
			);
		});
		if (tileLike.length < kids.length || kids.some((k) => getComputedStyle(k).transform !== 'none'))
			continue;
		if (debug) out.push({ kind: 'info', what: `grid ${name(c)} (${kids.length} tiles) checked` });
		const rs = kids.map((k) => k.getBoundingClientRect());
		const h = [];
		const v = [];
		const order = rs
			.map((r, i) => i)
			.sort((x, y) => rs[x].left - rs[y].left || rs[x].top - rs[y].top);
		for (let i = 0; i < order.length; i++)
			for (let j = 0; j < order.length; j++) {
				if (i === j) continue;
				const a = rs[order[i]];
				const b = rs[order[j]];
				const vOverlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
				const hOverlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
				if (vOverlap > Math.min(a.height, b.height) * 0.5 && b.left >= a.right - 0.5) {
					// the nearest neighbour to the right
					const nearer = order.some((k) => {
						if (k === order[i] || k === order[j]) return false;
						const q = rs[k];
						return (
							q.left >= a.right - 0.5 &&
							q.left < b.left - 0.5 &&
							Math.min(a.bottom, q.bottom) - Math.max(a.top, q.top) > 0
						);
					});
					if (!nearer) h.push(b.left - a.right);
				}
				if (hOverlap > Math.min(a.width, b.width) * 0.5 && b.top >= a.bottom - 0.5) {
					const nearer = order.some((k) => {
						if (k === order[i] || k === order[j]) return false;
						const q = rs[k];
						return (
							q.top >= a.bottom - 0.5 &&
							q.top < b.top - 0.5 &&
							Math.min(a.right, q.right) - Math.max(a.left, q.left) > 0
						);
					});
					if (!nearer) v.push(b.top - a.bottom);
				}
			}
		const spread = (xs) => (xs.length > 1 ? Math.max(...xs) - Math.min(...xs) : 0);
		if (spread(h) > 1.5)
			out.push({
				kind: 'grid',
				what: `${name(c)} has sideways gaps from ${Math.round(Math.min(...h))} to ${Math.round(Math.max(...h))}px between its cards`
			});
		if (spread(v) > 1.5)
			out.push({
				kind: 'grid',
				what: `${name(c)} has gaps from ${Math.round(Math.min(...v))} to ${Math.round(Math.max(...v))}px between its rows`
			});
	}

	// ---- button: text keeps 12px from the button's own edge
	for (const b of main.querySelectorAll('a,button,[role="button"]')) {
		if (!shown(b) || hiddenBy(b) || scrolls(b)) continue;
		const s = getComputedStyle(b);
		const visual =
			!clear(s.backgroundColor) ||
			parseFloat(s.borderTopWidth) > 0 ||
			(s.boxShadow !== 'none' && /inset/.test(s.boxShadow));
		if (!visual || !b.textContent.trim() || parseFloat(s.borderTopLeftRadius) < 6) continue;
		if (b.querySelector('img,video') || b.getBoundingClientRect().width > mainW * 0.9) continue;
		const range = document.createRange();
		range.selectNodeContents(b);
		const cr = range.getBoundingClientRect();
		const br = b.getBoundingClientRect();
		const side = Math.min(cr.left - br.left, br.right - cr.right);
		if (side < 11.5 && side > -1)
			out.push({
				kind: 'button',
				what: `${name(b)} keeps ${Math.round(side)}px between its text and its edge (least 12px)`
			});
	}

	if (document.documentElement.scrollWidth > innerWidth)
		out.push({ kind: 'gutter', what: 'the page scrolls sideways' });
	return out;
}

/** Runs in the page: fixed controls over content (motion on). */
async function overlapChecks({ touch }) {
	const out = [];
	const wait = (ms) => new Promise((r) => setTimeout(r, ms));
	const shown = (e) => {
		const s = getComputedStyle(e);
		const r = e.getBoundingClientRect();
		return (
			s.visibility !== 'hidden' &&
			s.display !== 'none' &&
			+s.opacity > 0.05 &&
			r.width > 1 &&
			r.height > 1
		);
	};
	const closed = (e) => !!e.closest('details:not([open])') && !e.closest('summary');
	const name = (e) =>
		(e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.classList[0] ? '.' + e.classList[0] : '')) +
		' "' +
		(
			e.innerText ||
			e.getAttribute('aria-label') ||
			e.getAttribute('href') ||
			e.querySelector('img')?.alt ||
			''
		)
			.trim()
			.replace(/\s+/g, ' ')
			.slice(0, 32) +
		'"';
	const fixed = () =>
		[...document.querySelectorAll('body *')].filter((e) => {
			const s = getComputedStyle(e);
			if (s.position !== 'fixed' || !shown(e) || s.pointerEvents === 'none') return false;
			const r = e.getBoundingClientRect();
			return r.width < innerWidth * 0.98 || r.height < innerHeight * 0.5;
		});
	const hit = (a, b) =>
		a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
	const main = document.querySelector('main');
	// 1. landing on an anchor: the section's heading must be clear of the fixed controls
	for (const s of main.querySelectorAll('[id]')) {
		const h = s.matches('h1,h2') ? s : s.querySelector('h1,h2');
		if (!h || !shown(s) || closed(s)) continue;
		if (!/^(section|div|header)$/i.test(s.tagName) && !h) continue;
		s.scrollIntoView({ behavior: 'instant', block: 'start' });
		await wait(250);
		if (!shown(h)) continue;
		const hr = h.getBoundingClientRect();
		if (hr.top > innerHeight || hr.bottom < 0) continue;
		for (const f of fixed()) {
			const fr = f.getBoundingClientRect();
			if (hit(hr, fr) && !f.contains(h)) {
				out.push({
					kind: 'anchor',
					what: `landing on #${s.id}: ${name(h)} is under the fixed ${name(f)}`
				});
				break;
			}
		}
	}
	// 2. the very end of the page: nothing a person presses may sit under a fixed control
	// Instant, like the anchor jumps above: the page's scrolling glides, and a measurement taken
	// mid-glide catches footer links as they pass behind the Dock on their way to the end.
	scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
	await wait(400);
	const fx = fixed();
	const controls = [
		...document.querySelectorAll(
			'main a, main button, main input, footer a, footer button, footer input'
		)
	].filter((e) => shown(e) && !closed(e) && !e.closest('[inert], [aria-hidden="true"]'));
	for (const c of controls) {
		const cr = c.getBoundingClientRect();
		if (cr.bottom < 0 || cr.top > innerHeight) continue;
		const f = fx.find((x) => !x.contains(c) && hit(cr, x.getBoundingClientRect()));
		if (f)
			out.push({
				kind: 'end',
				what: `${name(c)} is under the fixed ${name(f)} at the end of the page`
			});
	}
	// 3. touch targets
	if (touch) {
		scrollTo(0, 0);
		await wait(150);
		const all = [
			...document.querySelectorAll('a, button, input, select, textarea, summary, [role="button"]')
		].filter(
			(e) =>
				shown(e) &&
				!closed(e) &&
				!e.closest('[inert], [aria-hidden="true"]') &&
				!e.matches('input[type="checkbox"], input[type="radio"], .trap, [tabindex="-1"]')
		);
		const seen = new Set();
		for (const e of all) {
			// layout size (offset*), so a panel still settling in at 96% scale does not read as small
			const r = {
				width: e.offsetWidth || e.getBoundingClientRect().width,
				height: e.offsetHeight || e.getBoundingClientRect().height
			};
			const inline = getComputedStyle(e).display === 'inline' && e.closest('p, li, figcaption');
			if (inline) continue;
			if (r.height < 43.5 || r.width < 43.5) {
				const key = name(e);
				if (!seen.has(key))
					out.push({
						kind: 'target',
						what: `${key} is ${Math.round(r.width)}x${Math.round(r.height)}px (least 44px)`
					});
				seen.add(key);
			}
		}
		// two controls less than 8px apart (the fixed Dock and Menu are their own pill)
		const flow = all.filter(
			(e) =>
				!e.closest('header, nav, .dock') &&
				!(getComputedStyle(e).display === 'inline' && e.closest('p, li, figcaption'))
		);
		const near = new Set();
		for (let i = 0; i < flow.length; i++)
			for (let j = i + 1; j < flow.length; j++) {
				const a = flow[i];
				const b = flow[j];
				if (a.contains(b) || b.contains(a)) continue;
				// the rows of one list (FAQ questions, fold rows) touch on purpose
				if (a.tagName === 'SUMMARY' && b.tagName === 'SUMMARY') continue;
				const x = a.getBoundingClientRect();
				const y = b.getBoundingClientRect();
				// in layout pixels, like the size check: a panel still settling in at 96% scale
				// draws an 8px gap as 7.7px (seen in CI, 2026-12-03)
				const scale = x.width / (a.offsetWidth || x.width) || 1;
				const dx = Math.max(x.left - y.right, y.left - x.right) / scale;
				const dy = Math.max(x.top - y.bottom, y.top - x.bottom) / scale;
				if (Math.max(dx, dy) >= 0 && Math.max(dx, dy) < 7.5 && Math.min(dx, dy) < 0) {
					const key = name(a) + ' / ' + name(b);
					if (!near.has(key))
						out.push({
							kind: 'target',
							what: `${name(a)} and ${name(b)} are ${Math.round(Math.max(dx, dy))}px apart (least 8px)`
						});
					near.add(key);
				}
			}
	}
	return out;
}

// The one button people come for must be where it was when they reach for it (2027-01-02: the robot
// check's box arrived seconds after the page and pushed "Email me a code" down 91px).
const STEADY = [
	['/sign-in', 'Email me a code'],
	['/try', 'Send it']
].filter(([r]) => ROUTES.includes(r));
const ROBOT = `window.turnstile = {
	render(el, o) {
		setTimeout(() => {
			const box = document.createElement('div');
			box.style.cssText = 'width:300px;height:65px';
			el.append(box);
			o['before-interactive-callback']();
		}, 400);
		return 'stand-in';
	},
	reset() {},
	remove() {},
	getResponse() {}
};
window.__cvTurnstileLoaded();`;

async function steadyChecks(browser, route, label, [width, height]) {
	const touch = width < 1024;
	const ctx = await browser.newContext({
		viewport: { width, height },
		isMobile: touch,
		hasTouch: touch,
		bypassCSP: true
	});
	const page = await ctx.newPage();
	await page.route('https://challenges.cloudflare.com/**', (r) =>
		r.fulfill({ contentType: 'text/javascript', body: ROBOT })
	);
	// The local copy has no site key, so the page is handed one on its way in.
	await page.route(
		(u) => u.href === base + route,
		async (r) => {
			const res = await r.fetch();
			const html = (await res.text()).replace('turnstileKey:null', 'turnstileKey:"stand-in"');
			await r.fulfill({ response: res, body: html });
		}
	);
	await page.addInitScript((words) => {
		if (window.PublicKeyCredential)
			PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = async () => true;
		const tops = (window.__tops = new Set());
		const look = () => {
			const el = [...document.querySelectorAll('button')].find((b) =>
				b.textContent.trim().startsWith(words)
			);
			if (el) tops.add(Math.round(el.getBoundingClientRect().top + scrollY));
			requestAnimationFrame(look);
		};
		requestAnimationFrame(look);
	}, label);
	await page.goto(base + route, { waitUntil: 'networkidle' });
	const field = page.locator('form input:is([type=email], [type=text])').first();
	await field.focus();
	await page.waitForFunction(() => document.querySelector('.ts')?.firstElementChild);
	await page.waitForTimeout(600);
	const found = [];
	const tops = await page.evaluate(() => [...window.__tops]);
	if (Math.max(...tops) - Math.min(...tops) > 1)
		found.push(`"${label}" moves while the page loads (${tops.join(', ')}px from the top)`);
	await field.fill(route === '/sign-in' ? 'sam@example.com' : 'Sam');
	await page.locator('button', { hasText: label }).first().click();
	await page.waitForTimeout(600);
	const box = await page.evaluate(() => {
		const el = document.querySelector('.ts');
		return el.checkVisibility({ visibilityProperty: true }) && el.getBoundingClientRect().height;
	});
	if (!box) found.push("the robot check's box does not show after the press");
	await ctx.close();
	return found;
}

const { chromium } = playwright();
const browser = await chromium.launch();
const report = [];
const problemCount = () => report.filter((r) => r.kind !== 'info').length;
const runs = [
	...WIDTHS.map(([w, h]) => ({ w, h, large: false })),
	...LARGE.map((w) => ({ w, h: WIDTHS.find((x) => x[0] === w)[1], large: true }))
];
for (const { w, h, large } of runs) {
	const touch = w < 1024;
	for (const mode of large ? ['layout'] : ['layout', 'overlap']) {
		const ctx = await browser.newContext({
			viewport: { width: w, height: h },
			isMobile: touch,
			hasTouch: touch,
			reducedMotion: mode === 'layout' ? 'reduce' : 'no-preference'
		});
		if (large) await ctx.addCookies([{ name: 'text', value: 'large', url: base + '/' }]);
		if (traceDir) await ctx.tracing.start({ screenshots: true, snapshots: true });
		const page = await ctx.newPage();
		for (const route of ROUTES) {
			await page.goto(base + route, { waitUntil: 'networkidle' });
			await page.waitForTimeout(mode === 'layout' ? 300 : 1800);
			const found =
				mode === 'layout'
					? await page.evaluate(layoutChecks, { gutter: minGutter(w), debug })
					: await page.evaluate(overlapChecks, { touch });
			for (const f of found) report.push({ route, width: large ? `${w}L` : w, ...f });
		}
		if (traceDir)
			await ctx.tracing.stop({
				path: join(traceDir, `ui-space-${w}${large ? 'L' : ''}-${mode}.zip`)
			});
		await ctx.close();
	}
}
for (const [route, label] of STEADY)
	for (const size of WIDTHS.filter(([w]) => w === 390 || w === 1440))
		for (const what of await steadyChecks(browser, route, label, size))
			report.push({ route, width: size[0], kind: 'steady', what });
await browser.close();
const problems = problemCount();

if (asJson) {
	console.log(JSON.stringify(report));
} else {
	const byKind = {};
	for (const r of report) if (r.kind !== 'info') byKind[r.kind] = (byKind[r.kind] || 0) + 1;
	// one line per distinct problem, with the widths it shows at
	const merged = new Map();
	for (const r of report) {
		const key = `${r.kind}|${r.route}|${r.what
			.replace(/\d+px/g, 'Npx')
			.replace(/\d+x\d+/g, 'NxN')
			.replace(/about \d+/g, 'about N')}`;
		const m = merged.get(key) ?? { ...r, widths: [] };
		m.widths.push(r.width);
		merged.set(key, m);
	}
	for (const m of [...merged.values()].sort((a, b) =>
		(a.kind + a.route).localeCompare(b.kind + b.route)
	))
		console.log(`${m.kind.padEnd(7)} ${m.route.padEnd(10)} [${m.widths.join(',')}] ${m.what}`);
	console.log(
		`ui-space: ${ROUTES.length} pages x ${runs.length} widths, ${problems} problems` +
			(problems
				? ' (' +
					Object.entries(byKind)
						.map(([k, n]) => `${k} ${n}`)
						.join(', ') +
					')'
				: '')
	);
}
process.exit(problems ? 1 : 0);
