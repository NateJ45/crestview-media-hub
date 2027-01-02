<script lang="ts">
	// A glossary word in running text (DESIGN.md "Glossary terms"): a dotted underline that opens
	// a small card with what the word means, an optional "Tell me more" and an optional link.
	// It is a real button with a native popover (popover="auto"), so a tap, a click, Enter or
	// Space opens it, Esc or a tap anywhere else closes it, and the browser keeps one open at a
	// time. A mouse resting on the word opens it after a short wait as well, and a click then
	// keeps it open. The card sits in the top layer, so a table or card never clips it, and it
	// is placed beside the word inside the window (8px from each edge, at 320px wide too).
	// Not part of the overlay queue (overlays.svelte.ts): like Tooltip it is anchored to the
	// word and only ever opened by the person.
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import { TERMS_PAGE, termAnchor, type GlossaryTerm } from '#lib/glossary-match.js';

	let { term, text }: { term: GlossaryTerm; text: string } = $props();

	const uid = $props.id();
	const cardId = `term-${uid}`;
	const headId = `term-h-${uid}`;
	let btn = $state<HTMLButtonElement>();
	let card = $state<HTMLElement>();
	let pos = $state({ top: 0, left: 0, width: 320 });
	let above = $state(false);
	let more = $state(false);
	/** Opened by a resting mouse (it closes again when the mouse leaves), not by a press. */
	let byHover = false;
	let openTimer: ReturnType<typeof setTimeout> | undefined;
	let closeTimer: ReturnType<typeof setTimeout> | undefined;

	const isOpen = () => !!card?.matches(':popover-open');
	const external = (href: string) => /^https?:\/\//.test(href);

	function place() {
		if (!btn || !card) return;
		const r = btn.getClientRects()[0] ?? btn.getBoundingClientRect();
		const vw = document.documentElement.clientWidth;
		const vh = window.innerHeight;
		const width = Math.min(320, vw - 16);
		const left = Math.min(Math.max(8, r.left), vw - width - 8);
		const h = card.offsetHeight;
		above = r.bottom + 8 + h > vh - 8 && r.top - 8 - h >= 8;
		pos = { width, left, top: above ? r.top - 8 - h : r.bottom + 8 };
	}

	function onToggle(e: ToggleEvent) {
		if (e.newState === 'open') {
			place();
			// Its height is known once it is drawn at the right width.
			requestAnimationFrame(place);
			addEventListener('scroll', place, { capture: true, passive: true });
			addEventListener('resize', place, { passive: true });
		} else {
			byHover = false;
			more = false;
			removeEventListener('scroll', place, { capture: true });
			removeEventListener('resize', place);
		}
	}

	function onClick(e: MouseEvent) {
		// Opened by a resting mouse: the click keeps it open instead of toggling it shut.
		if (byHover && isOpen()) {
			e.preventDefault();
			byHover = false;
		}
		clearTimeout(openTimer);
	}

	function hoverIn(e: PointerEvent) {
		if (e.pointerType !== 'mouse') return;
		clearTimeout(closeTimer);
		if (isOpen()) return;
		clearTimeout(openTimer);
		openTimer = setTimeout(() => {
			if (!card || isOpen()) return;
			byHover = true;
			card.showPopover();
		}, 450);
	}
	function hoverOut(e: PointerEvent) {
		if (e.pointerType !== 'mouse') return;
		clearTimeout(openTimer);
		if (!byHover) return;
		clearTimeout(closeTimer);
		closeTimer = setTimeout(() => {
			if (byHover && isOpen() && !card?.matches(':focus-within')) card?.hidePopover();
		}, 250);
	}

	$effect(() => () => {
		clearTimeout(openTimer);
		clearTimeout(closeTimer);
		removeEventListener('scroll', place, { capture: true });
		removeEventListener('resize', place);
	});
</script>

<button
	bind:this={btn}
	type="button"
	class="term"
	popovertarget={cardId}
	aria-haspopup="dialog"
	onclick={onClick}
	onpointerenter={hoverIn}
	onpointerleave={hoverOut}
>
	{text}
</button><span
	bind:this={card}
	id={cardId}
	class="card"
	class:above
	popover="auto"
	role="dialog"
	tabindex="-1"
	aria-labelledby={headId}
	style:top="{pos.top}px"
	style:left="{pos.left}px"
	style:width="{pos.width}px"
	ontoggle={onToggle}
	onpointerenter={hoverIn}
	onpointerleave={hoverOut}
>
	<span class="head" id={headId}>{term.term}</span>
	<span class="short">{term.short}</span>
	{#if term.more}
		{#if more}
			<!-- The button goes away, so focus moves to the words it opened (read out next). -->
			<span class="more" tabindex="-1" {@attach (el) => el.focus()}>{term.more}</span>
		{:else}
			<button type="button" class="link-btn" aria-expanded="false" onclick={() => (more = true)}>
				Tell me more
			</button>
		{/if}
	{/if}
	<span class="foot">
		{#if term.href}
			<a
				class="go"
				href={term.href}
				target={external(term.href) ? '_blank' : undefined}
				rel={external(term.href) ? 'noopener noreferrer' : undefined}
			>
				{term.hrefLabel || 'Read more'}{#if external(term.href)}<span class="visually-hidden">
						(opens another site)
					</span>{/if}
			</a>
		{/if}
		{#if can(page.data.myRoles, 'team.enter')}
			<a class="all" href="{TERMS_PAGE}#{termAnchor(term.id)}">All terms</a>
		{/if}
	</span>
</span>

<style>
	.term {
		display: inline;
		padding: 0;
		margin: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		line-height: inherit;
		text-align: inherit;
		text-decoration-line: underline;
		text-decoration-style: dotted;
		text-decoration-thickness: 2px;
		text-decoration-color: var(--acc);
		text-underline-offset: 0.22em;
		cursor: help;
		border-radius: var(--r-hair);
		transition: background-color var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.term:hover {
			background: var(--accbg);
		}
	}
	.term:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	.term:has(+ .card:popover-open) {
		background: var(--accbg);
	}

	.card {
		position: fixed;
		inset: auto;
		margin: 0;
		box-sizing: border-box;
		max-height: calc(100dvh - 16px);
		overflow-y: auto;
		padding: var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--e-3);
		font-size: var(--t-base);
		font-weight: var(--w-regular);
		font-style: normal;
		line-height: var(--lh-body);
		text-align: left;
		opacity: 1;
		transform: none;
		transition:
			opacity var(--dur-2) var(--ease-out),
			transform var(--dur-2) var(--ease-out),
			display var(--dur-2) allow-discrete,
			overlay var(--dur-2) allow-discrete;
	}
	.card:popover-open {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.card:not(:popover-open) {
		opacity: 0;
		transform: translateY(-4px);
	}
	@starting-style {
		.card:popover-open {
			opacity: 0;
			transform: translateY(-4px);
		}
	}
	.card.above:not(:popover-open) {
		transform: translateY(4px);
	}
	.head {
		font-weight: var(--w-bold);
		font-size: var(--t-md);
		line-height: var(--lh-snug);
	}
	.short,
	.more {
		display: block;
	}
	.more {
		outline: none;
		color: var(--ink2);
	}
	.link-btn {
		align-self: flex-start;
		min-height: var(--tap);
		margin: calc(var(--s-2) * -1) 0;
		padding: 0;
		border: 0;
		background: none;
		color: var(--acc);
		font: inherit;
		font-weight: var(--w-bold);
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0 var(--s-4);
		padding-top: var(--s-2);
		border-top: 1px solid var(--ln);
	}
	.foot a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		color: var(--acc);
		font-weight: var(--w-bold);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.foot .all {
		margin-left: auto;
		color: var(--ink2);
		font-weight: var(--w-semi);
		font-size: var(--t-sm);
	}
	.link-btn:focus-visible,
	.foot a:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
		border-radius: var(--r-hair);
	}

	@media (prefers-reduced-motion: reduce) {
		.card,
		.card:not(:popover-open),
		.card.above:not(:popover-open) {
			transform: none;
		}
		@starting-style {
			.card:popover-open {
				transform: none;
			}
		}
	}
	@media print {
		.term {
			text-decoration: none;
		}
		.card {
			display: none;
		}
	}
</style>
