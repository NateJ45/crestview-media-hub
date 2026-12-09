<script lang="ts" module>
	export interface Peeked {
		/** The rota name (what the directory looks people up by). */
		name: string;
		/** The reader themself: drawn with a ring, and named "You". */
		you?: boolean;
		/** An empty slot: "Someone needed", no link. */
		needed?: boolean;
	}
</script>

<script lang="ts">
	// Who is on a job, as a small stack of avatars that opens a card with their names and a link
	// to each profile in the team directory (DESIGN.md "Person peek"). Built like Term: a real
	// button with a native popover (popover="auto"), so a tap, a click, Enter or Space opens it,
	// Esc or a tap elsewhere closes it, and a mouse resting on it opens it after a short wait.
	// The card sits in the top layer, beside the button and inside the window at 320px too.
	// The button is the whole stack, so the target stays 40px (44px on touch) however many
	// people there are. `link` is false where the reader may not open the directory. A leader
	// (rota.read) also gets "People": the person's page in the leaders' People area.
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import Avatar from './Avatar.svelte';

	let {
		people,
		role,
		link = true
	}: {
		people: Peeked[];
		/** What they are doing, the card's heading ("Sound"). */
		role: string;
		link?: boolean;
	} = $props();

	const SHOWN = 3;
	const leader = $derived(can(page.data.myRoles, 'rota.read'));
	const uid = $props.id();
	const cardId = `peek-${uid}`;
	const headId = `peek-h-${uid}`;
	let btn = $state<HTMLButtonElement>();
	let card = $state<HTMLElement>();
	let pos = $state({ top: 0, left: 0, width: 280 });
	let above = $state(false);
	let byHover = false;
	let openTimer: ReturnType<typeof setTimeout> | undefined;
	let closeTimer: ReturnType<typeof setTimeout> | undefined;

	const label = (p: Peeked) => (p.needed ? 'Someone needed' : p.you ? `You (${p.name})` : p.name);
	const spoken = $derived(
		`${role}: ${people.map((p) => (p.needed ? 'someone needed' : p.you ? 'you' : p.name)).join(', ')}`
	);
	const isOpen = () => !!card?.matches(':popover-open');

	function place() {
		if (!btn || !card) return;
		const r = btn.getBoundingClientRect();
		const vw = document.documentElement.clientWidth;
		const vh = window.innerHeight;
		const width = Math.min(280, vw - 16);
		const left = Math.min(Math.max(8, r.left + r.width / 2 - width / 2), vw - width - 8);
		const h = card.offsetHeight;
		above = r.bottom + 8 + h > vh - 8 && r.top - 8 - h >= 8;
		pos = { width, left, top: above ? r.top - 8 - h : r.bottom + 8 };
	}
	function onToggle(e: ToggleEvent) {
		if (e.newState === 'open') {
			place();
			requestAnimationFrame(place);
			addEventListener('scroll', place, { capture: true, passive: true });
			addEventListener('resize', place, { passive: true });
		} else {
			byHover = false;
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
		}, 350);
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
	// Inside a <label> (Segmented): a press on the card's words must not pick that option.
	function keepOff(e: MouseEvent) {
		if (!(e.target as Element).closest('a, button')) e.preventDefault();
	}

	$effect(() => () => {
		clearTimeout(openTimer);
		clearTimeout(closeTimer);
		removeEventListener('scroll', place, { capture: true });
		removeEventListener('resize', place);
	});
</script>

{#if people.length}
	<button
		bind:this={btn}
		type="button"
		class="peek"
		popovertarget={cardId}
		aria-haspopup="dialog"
		aria-label={spoken}
		onclick={onClick}
		onpointerenter={hoverIn}
		onpointerleave={hoverOut}
	>
		{#each people.slice(0, SHOWN) as p, i (i)}
			<span class="face" class:you={p.you} class:needed={p.needed}>
				<Avatar name={p.needed ? '?' : p.name} size={24} face={p.needed ? null : undefined} />
			</span>
		{/each}
		{#if people.length > SHOWN}<span class="more">+{people.length - SHOWN}</span>{/if}
	</button><!-- svelte-ignore a11y_click_events_have_key_events -->
	<span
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
		onclick={keepOff}
	>
		<span class="head" id={headId}>{role}</span>
		<span class="rows">
			{#each people as p, i (i)}
				<span class="row">
					<Avatar name={p.needed ? '?' : p.name} size={32} face={p.needed ? null : undefined} />
					<span class="who">{label(p)}</span>
					{#if link && !p.needed}
						<a class="go" href="/my/team?who={encodeURIComponent(p.name)}">
							Profile<span class="visually-hidden">: {p.name}</span>
						</a>
					{/if}
					{#if leader && !p.needed && !p.you}
						<a class="go" href="/admin/people/{encodeURIComponent(p.name)}">
							People<span class="visually-hidden">: open {p.name} in People</span>
						</a>
					{/if}
				</span>
			{/each}
		</span>
	</span>
{/if}

<style>
	.peek {
		position: relative;
		z-index: 1;
		display: inline-flex;
		align-items: center;
		align-self: stretch;
		min-width: var(--btn-h);
		margin: 0 calc(var(--s-3) * -1) 0 var(--s-1);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
		transition: background-color var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.peek:hover {
			background: color-mix(in srgb, var(--ink) 8%, transparent);
		}
	}
	.peek:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 0;
	}
	.peek:has(+ .card:popover-open) {
		background: color-mix(in srgb, var(--ink) 8%, transparent);
	}
	.face {
		display: inline-flex;
		border-radius: var(--r-pill);
		box-shadow: var(--ring-gap);
	}
	.face + .face {
		margin-left: calc(var(--s-1h) * -1);
	}
	.face.you {
		box-shadow: /* raw-ok: layered ring and drop shadow with no matching token */
			0 0 0 2px var(--sf),
			0 0 0 4px var(--acc);
	}
	.face.needed :global(.av) {
		background: var(--sf2);
		color: var(--ink2);
		box-shadow: var(--ring-firm);
	}
	.more {
		margin-left: var(--s-1);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}

	.card {
		position: fixed;
		inset: auto;
		margin: 0;
		box-sizing: border-box;
		max-height: calc(100dvh - 16px);
		overflow-y: auto;
		padding: var(--s-3) var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--e-3);
		font-size: var(--t-base);
		font-weight: var(--w-regular);
		line-height: var(--lh-body);
		text-align: left;
		cursor: auto;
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
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.rows {
		display: flex;
		flex-direction: column;
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
	}
	.who {
		flex: 1;
		min-width: 0;
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.go {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		color: var(--acc);
		font-weight: var(--w-bold);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.go:focus-visible {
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
		.card {
			display: none;
		}
	}
</style>
