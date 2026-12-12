<script lang="ts">
	// A running tour (DESIGN.md "Tours and tips"): the page dims, the target is lit with a ring,
	// and a labelled dialog sits beside it (a sheet above the tab bar on phones). It follows the
	// target as the page scrolls or resizes, never covers it, steps aside while a dialog, a toast
	// or a moment card is up, and puts focus back where it was. A step whose target is not on
	// screen is dropped silently. Motion: the light glides and the card fades in (under 200ms);
	// reduced motion fades only.
	import { onMount, tick, untrack } from 'svelte';
	import Button from '../ui/Button.svelte';
	import Icon from '../Icon.svelte';
	import { DUR, EASE_OUT, prefersReducedMotion } from '#lib/motion.js';
	import {
		centred,
		placeBeside,
		placeSheet,
		scrollNeeded,
		type Placed,
		type Rect
	} from '#lib/tours/place.js';
	import { stepsFor } from '#lib/tours/rules.js';
	import {
		busyScreen,
		findTarget,
		inChrome,
		nameOf,
		onAir,
		rectOf,
		screenNow
	} from '#lib/tours/screen.js';
	import type { Running } from '#lib/tours/store.svelte.js';
	import type { TourStep } from '#lib/tours/types.js';

	let {
		run,
		onend,
		ondrop
	}: {
		run: Running;
		onend: (outcome: 'finished' | 'skipped') => void;
		ondrop: () => void;
	} = $props();

	/** Below this the card is a sheet above the tab bar. */
	const PHONE = 700;
	const PAD = 4;

	let steps = $state<TourStep[]>([]);
	let i = $state(0);
	let ready = $state(false);
	let paused = $state(false);
	let lit = $state('');
	let box = $state<{ x: number; y: number; side: Placed['side']; spot: Rect | null; r: number }>({
		x: 0,
		y: 0,
		side: 'centre',
		spot: null,
		r: 8
	});
	let pop = $state<HTMLElement>();
	let ring = $state<HTMLElement>();

	const step = $derived(steps[i]);
	const invite = $derived(step?.advance === 'click');
	const last = $derived(i === steps.length - 1);
	const screen = $state({ w: 0, h: 0 });

	let target: HTMLElement | null = null;
	let described: { el: HTMLElement; was: string | null } | null = null;
	let back: HTMLElement | null = null;
	let frame = 0;
	let turn = 0;

	function undescribe() {
		if (!described) return;
		const { el, was } = described;
		if (was === null) el.removeAttribute('aria-describedby');
		else el.setAttribute('aria-describedby', was);
		el.removeEventListener('click', used, true);
		el.removeAttribute('data-tour-lit');
		described = null;
	}

	function describe(el: HTMLElement) {
		undescribe();
		described = { el, was: el.getAttribute('aria-describedby') };
		el.setAttribute('aria-describedby', 'tour-body');
		el.setAttribute('data-tour-lit', '');
		if (invite) el.addEventListener('click', used, true);
	}

	/** The person did the thing a step asked for: a real control, not the space round it. */
	function used(e: Event) {
		if (!(e.target as Element).closest('a, button, input, select, label, summary')) return;
		// Compare the step itself: what was tapped may hide, and its step be dropped meanwhile.
		const was = step;
		setTimeout(() => step === was && next(), 80);
	}

	function layout(): Placed | null {
		if (!pop) return null;
		const s = screenNow();
		screen.w = s.w;
		screen.h = s.h;
		const size = { w: pop.offsetWidth, h: pop.offsetHeight };
		if (!target) return centred(size, s);
		const r = rectOf(target);
		const x = Math.max(2, r.x - PAD);
		const padded = {
			x,
			y: r.y - PAD,
			w: Math.min(s.w - 2, r.x + r.w + PAD) - x,
			h: r.h + PAD * 2
		};
		return s.w < PHONE ? placeSheet(padded, size, s) : placeBeside(padded, size, s, step?.place);
	}

	function apply() {
		const p = layout();
		if (!p) return;
		const radius = target ? parseFloat(getComputedStyle(target).borderTopLeftRadius) || 6 : 8;
		const next = { x: p.x, y: p.y, side: p.side, spot: p.spot, r: radius + PAD };
		if (JSON.stringify(next) !== JSON.stringify(box)) box = next;
	}

	/** Scroll so the thing is in the clear, with room for the card. */
	function bring(el: HTMLElement) {
		if (inChrome(el) || !pop) return;
		// Nested scrollers (a chip row, a console panel) first, then the window.
		el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
		const s = screenNow();
		const dy = scrollNeeded(rectOf(el), { h: pop.offsetHeight }, s, s.w < PHONE);
		if (dy) window.scrollBy({ top: dy, behavior: 'instant' });
	}

	/** The top part of something too tall to light whole: a card's heading, a list's first row.
	 *  A step that asks for a tap keeps to the rows, so there is still something to tap. */
	function smaller(el: HTMLElement): HTMLElement | null {
		const wide = Math.min(120, el.getBoundingClientRect().width * 0.5);
		const shown = (n: Element) => {
			const r = n.getBoundingClientRect();
			return r.height >= 28 && r.width >= wide && n.checkVisibility();
		};
		const head = invite ? null : el.querySelector<HTMLElement>(':scope > header');
		if (head && shown(head)) return head;
		if (invite) return [...el.querySelectorAll<HTMLElement>('li')].find(shown) ?? null;
		if (el.matches('a, button, header, summary, h1, h2, h3, p, li > *')) return null;
		return ([...el.children] as HTMLElement[]).find(shown) ?? null;
	}

	/** Light the whole thing if the card can stand clear of it, else the top of it. */
	function settle(el: HTMLElement) {
		let node = el;
		for (let n = 0; n < 5; n++) {
			target = node;
			bring(node);
			const p = layout();
			const tall = node.getBoundingClientRect().height;
			if (!p?.spot || p.spot.h >= tall) break;
			const inner = smaller(node);
			if (!inner) break;
			node = inner;
		}
		describe(target!);
	}

	/** Bring step `at` up, moving past any whose target is not there. */
	async function show(at: number, dir: 1 | -1) {
		const mine = ++turn;
		ready = ring ? ready : false;
		let n = at;
		let el: HTMLElement | null = null;
		const list = [...steps];
		while (n >= 0 && n < list.length) {
			const key = list[n].target;
			if (!key) break;
			el = findTarget(key);
			if (el) break;
			list.splice(n, 1);
			if (dir === -1) n -= 1;
		}
		steps = list;
		if (n < 0) return void show(0, 1);
		if (n >= list.length) {
			if (list.length === 0) return ondrop();
			return onend('finished');
		}
		const from = box.spot;
		undescribe();
		target = el;
		i = n;
		lit = el ? nameOf(el) : '';
		await tick();
		if (mine !== turn || !pop) return;
		if (el) settle(el);
		apply();
		ready = true;
		await tick();
		if (mine !== turn) return;
		enter(from);
		pop.focus({ preventScroll: true });
	}

	function enter(from: Rect | null) {
		const still = prefersReducedMotion();
		const timing = { duration: DUR.swap, easing: EASE_OUT };
		pop?.animate?.(
			still
				? [{ opacity: 0 }, { opacity: 1 }]
				: [
						{ opacity: 0, transform: 'translateY(6px)' },
						{ opacity: 1, transform: 'none' }
					],
			timing
		);
		const to = box.spot;
		if (!ring || !to) return;
		const px = (r: Rect) => ({
			left: `${r.x}px`,
			top: `${r.y}px`,
			width: `${r.w}px`,
			height: `${r.h}px`
		});
		ring.animate?.(
			still || !from ? [{ opacity: 0.2 }, { opacity: 1 }] : [px(from), px(to)],
			timing
		);
	}

	function next() {
		if (last) onend('finished');
		else void show(i + 1, 1);
	}
	function prev() {
		if (i > 0) void show(i - 1, -1);
	}

	function follow() {
		frame = requestAnimationFrame(follow);
		if (run.auto && onAir()) return ondrop();
		const away = busyScreen();
		if (away !== paused) {
			paused = away;
			if (!away) queueMicrotask(() => pop?.focus({ preventScroll: true }));
		}
		if (!ready || paused) return;
		const key = step?.target;
		if (key && (!target?.isConnected || !target.checkVisibility())) {
			const found = findTarget(key);
			// A do-it step whose control hid itself was done: move on, keeping the count.
			if (!found) return void show(invite && !last ? i + 1 : i, 1);
			settle(found);
		}
		apply();
	}

	const focusables = (el: Element) => [
		...(el.matches('a[href], button, input, select, [tabindex]') ? [el as HTMLElement] : []),
		...el.querySelectorAll<HTMLElement>(
			'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
		)
	];

	function keys(e: KeyboardEvent) {
		if (paused || !pop) return;
		const eat = () => {
			e.preventDefault();
			e.stopPropagation();
		};
		if (e.key === 'Escape') {
			eat();
			onend('skipped');
		} else if (e.key === 'ArrowRight' && !e.altKey) {
			eat();
			next();
		} else if (e.key === 'ArrowLeft' && !e.altKey) {
			eat();
			prev();
		} else if (e.key === 'Enter' && document.activeElement === pop) {
			eat();
			next();
		} else if (e.key === 'Tab') {
			// Tab stays in the card (and in the control it invites you to use).
			const list = [...focusables(pop), ...(invite && target ? focusables(target) : [])].filter(
				(el) => el !== pop
			);
			if (!list.length) return eat();
			const at = list.indexOf(document.activeElement as HTMLElement);
			const to = e.shiftKey
				? at <= 0
					? list.length - 1
					: at - 1
				: at < 0 || at === list.length - 1
					? 0
					: at + 1;
			eat();
			list[to].focus();
		}
	}

	function keepFocus(e: FocusEvent) {
		const to = e.target as Node;
		if (paused || !ready || !pop || pop.contains(to)) return;
		if (invite && target?.contains(to)) return;
		pop.focus({ preventScroll: true });
	}

	onMount(() => {
		back = document.activeElement as HTMLElement | null;
		const narrow = window.innerWidth < 1024;
		// Steps whose target may only appear after an earlier "do it" step are kept for now.
		const all = untrack(() => stepsFor(run.tour, narrow));
		let invited = false;
		steps = all.filter((s) => {
			const keep =
				(!s.target || invited || !!findTarget(s.target)) && (!s.needs || !!findTarget(s.needs));
			invited ||= s.advance === 'click';
			return keep;
		});
		void show(0, 1);
		frame = requestAnimationFrame(follow);
		window.addEventListener('keydown', keys, true);
		document.addEventListener('focusin', keepFocus);
		return () => {
			turn++;
			cancelAnimationFrame(frame);
			window.removeEventListener('keydown', keys, true);
			document.removeEventListener('focusin', keepFocus);
			undescribe();
			const to = back;
			if (to?.isConnected && to !== document.body) to.focus({ preventScroll: true });
		};
	});

	// The four panes round the light, so nothing underneath is pressed by accident.
	const panes = $derived.by(() => {
		const s = box.spot;
		if (!s) return [{ x: 0, y: 0, w: screen.w, h: screen.h }];
		const bottom = s.y + s.h;
		return [
			{ x: 0, y: 0, w: screen.w, h: Math.max(0, s.y) },
			{ x: 0, y: bottom, w: screen.w, h: Math.max(0, screen.h - bottom) },
			{ x: 0, y: s.y, w: Math.max(0, s.x), h: s.h },
			{ x: s.x + s.w, y: s.y, w: Math.max(0, screen.w - s.x - s.w), h: s.h }
		];
	});
</script>

<div
	class="tour"
	class:ready
	class:paused
	data-tour-own
	data-side={box.side}
	data-step={step?.target}
	data-tour-id={run.tour.id}
>
	{#each panes as p, n (n)}
		<div
			class="pane"
			aria-hidden="true"
			style="left:{p.x}px;top:{p.y}px;width:{p.w}px;height:{p.h}px"
		></div>
	{/each}
	{#if box.spot}
		<div
			bind:this={ring}
			class="ring"
			class:open={invite}
			data-tour-ring
			aria-hidden="true"
			style="left:{box.spot.x}px;top:{box.spot.y}px;width:{box.spot.w}px;height:{box.spot
				.h}px;border-radius:{box.r}px"
		></div>
		{#if !invite}
			<div
				class="pane"
				aria-hidden="true"
				style="left:{box.spot.x}px;top:{box.spot.y}px;width:{box.spot.w}px;height:{box.spot.h}px"
			></div>
		{/if}
	{:else}
		<div class="dim" aria-hidden="true"></div>
	{/if}

	<div
		bind:this={pop}
		class="pop"
		role="dialog"
		aria-modal={invite ? 'false' : 'true'}
		aria-labelledby="tour-title"
		aria-describedby={lit ? 'tour-body tour-lit' : 'tour-body'}
		tabindex="-1"
		data-tour-pop
		style="left:{box.x}px;top:{box.y}px"
	>
		{#if step}
			<p class="count">
				<Icon name="help" size={16} stroke={2.4} />Step {i + 1} of {steps.length}
				<span class="bar" aria-hidden="true">
					{#each steps as s, n (s.title)}<i class:on={n <= i}></i>{/each}
				</span>
			</p>
			<h2 id="tour-title">{step.title}</h2>
			<p id="tour-body">{step.body}</p>
			{#if lit}<p id="tour-lit" class="visually-hidden">Highlighted: {lit}.</p>{/if}
			<div class="acts">
				<span class="skip">
					<Button size="sm" variant="quiet" onclick={() => onend('skipped')}>Skip tour</Button>
				</span>
				{#if i > 0}
					<Button size="sm" variant="secondary" onclick={prev}>Back</Button>
				{/if}
				<Button size="sm" onclick={next} iconEnd={last ? 'check' : 'arrow-right'}>
					{last ? 'Done' : 'Next'}
				</Button>
			</div>
		{/if}
	</div>
</div>

<style>
	.tour {
		position: fixed;
		inset: 0;
		z-index: var(--z-tour);
		pointer-events: none;
		visibility: hidden;
	}
	.tour.ready {
		visibility: visible;
	}
	.tour.paused {
		visibility: hidden;
	}
	.pane,
	.dim {
		position: fixed;
		pointer-events: auto;
	}
	.dim {
		inset: 0;
		background: var(--scrim);
		pointer-events: none;
	}
	/* The ring in the accent, a halo of the surface colour so it reads on navy and on white,
	   and the dimming of everything else, all in one box that glides between steps. */
	.ring {
		position: fixed;
		box-shadow: /* raw-ok: spotlight hole, rings plus the page veil */
			0 0 0 3px var(--acc),
			0 0 0 5px var(--sf),
			0 0 0 200vmax var(--scrim);
	}
	.pop {
		position: fixed;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		width: min(22rem, calc(100vw - 16px));
		max-height: calc(100dvh - 16px);
		overflow: auto;
		padding: var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--e-3);
		pointer-events: auto;
	}
	.pop:focus {
		outline: none;
	}
	.pop:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.count {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		color: var(--acc);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	.bar {
		display: flex;
		gap: var(--s-1);
		margin-left: auto;
	}
	.bar i {
		width: 14px;
		height: 5px;
		border-radius: var(--r-pill);
		background: var(--ln2);
		transition: background-color var(--dur-2) var(--ease-out);
	}
	.bar i.on {
		background: var(--acc);
	}
	h2 {
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
	}
	p {
		margin: 0;
		line-height: var(--lh-body);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: var(--s-2);
		padding-top: var(--s-2);
	}
	.skip {
		margin-right: auto;
		margin-left: calc(-1 * var(--s-2));
	}
	@media (max-width: 719.98px) {
		.pop {
			width: calc(100vw - 16px);
		}
	}
</style>
