<script lang="ts">
	// The worded cue on a table that scrolls sideways: "More columns" sits on the right end of
	// the head row while there is more to the right, and scrolls on by about a screen (less the
	// sticky first column). Hidden under 720px, where tables are phone rows. Put it after the
	// scroll box inside a positioned wrapper; `top` is the head row's offset in that wrapper.
	// Used by DataTable and the Schedule grid. docs/DESIGN.md "Lists and tables".
	import Icon from '../Icon.svelte';

	let {
		box,
		top = 0,
		flush = false
	}: {
		/** The element that scrolls sideways. */
		box: HTMLElement | undefined;
		top?: number;
		/** No rounded top-right corner (a toolbar sits above the head). */
		flush?: boolean;
	} = $props();

	let more = $state(false);
	function measure() {
		if (!box) return;
		more = box.scrollLeft < box.scrollWidth - box.clientWidth - 2;
	}
	$effect(() => {
		const el = box;
		if (!el) return;
		measure();
		el.addEventListener('scroll', measure, { passive: true });
		const ro = new ResizeObserver(measure);
		ro.observe(el);
		const t = el.querySelector('table');
		if (t) ro.observe(t);
		return () => {
			el.removeEventListener('scroll', measure);
			ro.disconnect();
		};
	});
	function on() {
		if (!box) return;
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const first = box.querySelector('th');
		box.scrollBy({
			left: Math.max(160, box.clientWidth - (first?.offsetWidth ?? 0) - 48),
			behavior: calm ? 'auto' : 'smooth'
		});
	}
</script>

{#if more}
	<button type="button" class="more" class:flush style:top="{top}px" onclick={on}>
		More columns
		<Icon name="chevron" size={16} stroke={2.4} />
	</button>
{/if}

<style>
	.more {
		display: none;
	}
	@media (min-width: 720px) {
		.more {
			position: absolute;
			right: 0;
			z-index: 3;
			display: inline-flex;
			align-items: center;
			gap: var(--s-1);
			height: 2.5rem;
			padding: 0 var(--s-3) 0 var(--s-4);
			border: 0;
			border-left: 1px solid var(--ln);
			border-radius: 0 var(--r-lg) 0 0;
			background: var(--sf2);
			color: var(--acc);
			font: inherit;
			font-size: var(--t-sm);
			font-weight: var(--w-bold);
			cursor: pointer;
			transition: background-color var(--dur-1) var(--press);
		}
		.more.flush {
			border-top-right-radius: 0;
		}
		.more:hover {
			background: var(--accbg);
		}
		.more:active {
			transform: scale(0.97);
		}
		.more:focus-visible {
			outline: 3px solid var(--acc);
			outline-offset: -3px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.more {
			transition: none;
		}
		.more:active {
			transform: none;
		}
	}
</style>
