<script lang="ts">
	// The public navigation, at every width: one quiet frosted navy bar floating at the bottom
	// of the screen (the tick-mark ruler and its caption strip were dropped 2026-11-29). It holds
	// the sections of the one landing page (hub.ts `dockItems`) and "Menu", which holds the
	// other pages, so the two never repeat (no Home item: the wordmark goes home). On a phone, items have an icon over a short label.
	// On home at most ONE item is marked (none at the very top or in 'why it matters'): the section in view (a section with no item of its own
	// belongs to a neighbour, `dockOwner`), and the lighter pill glides between items (a named
	// view transition element, like the team tab bar). On a mouse, a link swipes: two panels
	// rise behind it and the label rolls over. "Join" is the one filled item (white pill, navy
	// text): on home once the visitor is past the hero and until the Join section is on screen, on
	// other pages always (never on /try, which is the form). On a touch screen the Dock steps aside while a field in the closing form has focus, so it never sits over what is being typed. See docs/DESIGN.md "Public shell".
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import { dockItems } from '#lib/content/hub.js';
	import { currentSection, dockOwner } from './helpers.js';

	let { menuOpen = false, onmenu }: { menuOpen?: boolean; onmenu: () => void } = $props();

	const path = $derived(page.url.pathname.replace(/\/+$/, '') || '/');
	// Every home block id, in page order; '' = above the first (the top).
	const IDS = ['why', 'jobs', 'path', 'sunday', 'moments', 'team', 'questions', 'roles', 'join'];
	let here = $state('');
	// Home only: scrolled past the hero (some section is in view), and the Join section not yet.
	let pastHero = $state(false);
	let joinInView = $state(false);
	/** Join is the filled call to action: always off home (except on /try), on home between the two. */
	const joinFilled = $derived(
		path === '/' ? pastHero && !joinInView : path !== '/try' && !path.startsWith('/try/')
	);

	// Touch screens: out of the way while a closing-form field has focus (the on-screen keyboard
	// and the Dock would otherwise cover the field). Back on blur.
	let away = $state(false);
	const inClosingField = (t: EventTarget | null) =>
		t instanceof HTMLElement &&
		!!t.closest('.pub-closing-band') &&
		/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
	const coarse = () => matchMedia('(pointer: coarse)').matches;
	function onfocusin(e: FocusEvent) {
		if (coarse() && inClosingField(e.target)) away = true;
	}
	function onfocusout(e: FocusEvent) {
		if (!inClosingField(e.relatedTarget)) away = false;
	}

	let frame = 0;
	function measure() {
		frame = 0;
		const tops = IDS.flatMap((id) => {
			const el = document.getElementById(id);
			return el ? [{ id, top: el.getBoundingClientRect().top }] : [];
		});
		const section = currentSection(tops, innerHeight);
		here = dockOwner(section);
		pastHero = section !== '';
		const join = tops.find((t) => t.id === 'join');
		joinInView = !!join && join.top < innerHeight * 0.75;
	}
	function onscroll() {
		if (!frame) frame = requestAnimationFrame(measure);
	}
	onMount(() => {
		addEventListener('scroll', onscroll, { passive: true });
		document.addEventListener('focusin', onfocusin);
		document.addEventListener('focusout', onfocusout);
		measure();
		return () => {
			removeEventListener('scroll', onscroll);
			document.removeEventListener('focusin', onfocusin);
			document.removeEventListener('focusout', onfocusout);
			cancelAnimationFrame(frame);
		};
	});
	// A new page starts at the top: read the new sections once they are drawn.
	$effect(() => {
		void path;
		here = '';
		pastHero = false;
		joinInView = false;
		const t = setTimeout(() => {
			if (!frame) frame = requestAnimationFrame(measure);
		}, 300);
		return () => clearTimeout(t);
	});
</script>

<nav class="dock" class:away aria-label="Hub" inert={away || undefined}>
	<ul>
		{#each dockItems as item (item.href)}
			{@const on = path === '/' && here === item.section}
			<li>
				<a
					href={item.href}
					class="item"
					class:fill={item.section === 'join' && joinFilled}
					aria-current={on ? (item.section ? 'location' : 'page') : undefined}
				>
					{#if on}<span class="pill" aria-hidden="true"></span>{/if}
					<span class="sw s1" aria-hidden="true"></span>
					<span class="sw s2" aria-hidden="true"></span>
					<span class="ic"><Icon name={item.icon} size={22} /></span>
					<span class="lbl">
						<span class="t">{item.label}</span>
						<span class="t2" aria-hidden="true">{item.label}</span>
					</span>
				</a>
			</li>
		{/each}
		<li>
			<button
				type="button"
				class="item"
				aria-haspopup="dialog"
				aria-expanded={menuOpen}
				onclick={onmenu}
			>
				<span class="sw s1" aria-hidden="true"></span>
				<span class="sw s2" aria-hidden="true"></span>
				<span class="ic"><Icon name="menu" size={22} /></span>
				<span class="lbl">
					<span class="t">Menu</span>
					<span class="t2" aria-hidden="true">Menu</span>
				</span>
			</button>
		</li>
	</ul>
</nav>

<style>
	.dock {
		position: fixed;
		z-index: 25;
		left: 0;
		right: 0;
		bottom: max(12px, env(safe-area-inset-bottom));
		margin-inline: auto;
		width: fit-content;
		max-width: calc(100% - 16px);
		padding: 4px;
		border-radius: var(--r-pill);
		/* Prefixed line first: the build's CSS minifier keeps only the last of the pair. */
		-webkit-backdrop-filter: blur(16px) saturate(1.2);
		backdrop-filter: blur(16px) saturate(1.2);
		background: color-mix(in srgb, var(--chrome) 90%, transparent);
		box-shadow: 0 8px 22px -12px rgba(2, 16, 40, 0.5);
		/* Named on the blurred element itself, never a wrapper (DESIGN.md "Page transitions"). */
		view-transition-name: dock;
	}
	.dock.away {
		opacity: 0;
		pointer-events: none;
	}
	@media (prefers-reduced-motion: no-preference) {
		.dock {
			transition: opacity var(--dur-1) var(--press);
		}
	}
	ul {
		display: flex;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex: 1 1 0;
		min-width: 0;
	}
	.item {
		position: relative;
		isolation: isolate;
		display: flex;
		flex: 1;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		min-width: 3.5rem;
		min-height: 48px;
		padding: 4px 6px;
		border: 0;
		border-radius: var(--r-pill);
		background: transparent;
		color: var(--side-ink);
		font: inherit;
		font-size: var(--tab-label);
		font-weight: 600;
		line-height: 1.2;
		text-decoration: none;
		cursor: pointer;
	}
	.item[aria-current] {
		color: #ffffff;
		font-weight: 700;
	}
	.item:focus-visible {
		outline: 3px solid #ffffff;
		outline-offset: -3px;
	}
	/* The call to action: a white pill with navy text, at every width. */
	.item.fill,
	.item.fill[aria-current] {
		background: #ffffff;
		color: var(--chrome);
		font-weight: 700;
	}
	.item.fill:focus-visible {
		outline-offset: 2px;
	}
	.item.fill .sw {
		display: none !important;
	}
	@media (hover: hover) {
		.item.fill:hover {
			background: var(--skybg);
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.item {
			transition: background-color var(--dur-1) var(--press);
		}
	}
	.lbl {
		position: relative;
		display: grid;
		max-width: 100%;
		overflow: hidden;
		white-space: nowrap;
	}
	.t,
	.t2 {
		grid-area: 1 / 1;
		text-overflow: ellipsis;
		overflow: hidden;
	}
	.t2,
	.sw {
		display: none;
	}
	/* The current place: one named element so it glides to the new link on a page change. */
	.pill {
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		background: rgba(255, 255, 255, 0.18);
		view-transition-name: dock-indicator;
	}

	/* Phones: one steady width, five equal places. */
	@media (max-width: 719px) {
		.dock {
			width: calc(100% - 16px);
			max-width: 26rem;
		}
		.item {
			min-width: 0;
			padding-inline: 2px;
		}
	}

	@media (min-width: 720px) {
		li {
			flex: 0 0 auto;
		}
		.item {
			flex-direction: row;
			min-width: 0;
			min-height: 44px;
			padding: 0 var(--s-4);
			font-size: var(--t-sm);
		}
		.ic {
			display: none;
		}
	}

	/* A mouse (or keyboard focus) gets the swipe: sky then white rise behind the label and
	   the label rolls to a navy copy. About 450ms; nothing moves for reduced motion. */
	@media (min-width: 720px) and (hover: hover) and (pointer: fine) {
		.item {
			overflow: hidden;
		}
		.sw {
			display: block;
			position: absolute;
			inset: 0;
			z-index: -1;
			border-radius: inherit;
			pointer-events: none;
			transform: translateY(101%);
			transition: transform 320ms var(--ease-out);
		}
		.s1 {
			background: var(--sky);
		}
		.s2 {
			background: #ffffff;
			transition-delay: 70ms;
		}
		.t2 {
			display: block;
			color: #032868;
			transform: translateY(110%);
		}
		.t,
		.t2 {
			transition: transform 380ms var(--ease-out);
		}
		.item:hover .sw,
		.item:focus-visible .sw {
			transform: none;
		}
		.item:hover .t,
		.item:focus-visible .t {
			transform: translateY(-110%);
			transition-delay: 70ms;
		}
		.item:hover .t2,
		.item:focus-visible .t2 {
			transform: none;
			transition-delay: 70ms;
		}
		.item:focus-visible {
			outline-offset: -5px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.sw,
		.t,
		.t2 {
			display: none !important;
		}
		.t {
			display: block !important;
		}
		.item:hover {
			background: rgba(255, 255, 255, 0.14);
		}
	}
</style>
