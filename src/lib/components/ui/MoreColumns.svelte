<script lang="ts">
	// The worded cue on a table that scrolls sideways. Two shapes:
	// - default: "More columns" sits on the right end of the head row while there is more to the
	//   right, and scrolls on by about a screen (less the sticky first column). Used by DataTable
	//   and the full rota, whose last column is plain text.
	// - `rail`: the control has its own space, a slim rail down the right of the grid, so it never
	//   covers a header. The grid then shows whole columns only: every column after the sticky
	//   first one takes one width, the box ends on a column edge and scrolling snaps to columns,
	//   so no header or cell is cut mid-word. At the far end the rail takes you back.
	// Hidden under 720px, where tables are phone rows. Put it after the scroll box inside a
	// positioned wrapper; `top` is the head row's offset in that wrapper.
	// docs/DESIGN.md "Lists and tables".
	import Icon from '../Icon.svelte';

	let {
		box,
		top = 0,
		flush = false,
		rail = false
	}: {
		/** The element that scrolls sideways. */
		box: HTMLElement | undefined;
		top?: number;
		/** No rounded top-right corner (a toolbar sits above the head). */
		flush?: boolean;
		/** A rail beside the grid and whole columns only (see above). */
		rail?: boolean;
	} = $props();

	/** The rail's width, and the narrowest a column may be squeezed to. */
	const RAIL = 56;

	let more = $state(false);
	// Rail shape only: the table is wider than its frame, and how many columns are out of sight.
	let wide = $state(false);
	let hidden = $state(0);
	let step = 0;
	let railWidth = $state(RAIL);

	function clear(el: HTMLElement) {
		el.removeAttribute('data-mc-rail');
		el.style.removeProperty('--mc-col');
		el.style.removeProperty('--mc-first');
		el.style.removeProperty('margin-right');
	}
	function layout() {
		const el = box;
		const wrap = el?.parentElement;
		if (!el || !wrap) return;
		clear(el);
		const heads = [...el.querySelectorAll<HTMLElement>('thead th')];
		const phone = matchMedia('(max-width: 719.98px)').matches;
		// Natural widths, read with nothing of ours applied.
		if (phone || heads.length < 2 || el.scrollWidth <= wrap.clientWidth + 1) {
			wide = false;
			hidden = 0;
			return;
		}
		const first = heads[0].offsetWidth;
		const widest = Math.max(...heads.slice(1).map((h) => h.offsetWidth));
		const room = wrap.clientWidth - first - RAIL;
		const fit = Math.max(1, Math.floor(room / widest));
		const col = Math.floor(room / fit);
		step = col * fit;
		wide = true;
		el.setAttribute('data-mc-rail', '');
		el.style.setProperty('--mc-col', `${col}px`);
		el.style.setProperty('--mc-first', `${first}px`);
		railWidth = wrap.clientWidth - first - step;
		el.style.setProperty('margin-right', `${railWidth}px`);
		measure();
	}
	function measure() {
		if (!box) return;
		const left = box.scrollWidth - box.clientWidth - box.scrollLeft;
		more = left > 2;
		if (rail && wide) {
			const col = parseFloat(box.style.getPropertyValue('--mc-col')) || 1;
			hidden = Math.max(0, Math.round(left / col));
		}
	}
	$effect(() => {
		const el = box;
		if (!el) return;
		const again = rail ? layout : measure;
		again();
		el.addEventListener('scroll', measure, { passive: true });
		// The rail shape sets the box's own width, so it watches the frame and the rows, never
		// the box (that would loop).
		const ro = new ResizeObserver(again);
		if (rail) {
			if (el.parentElement) ro.observe(el.parentElement);
			const body = el.querySelector('tbody');
			if (body) ro.observe(body);
		} else {
			ro.observe(el);
			const t = el.querySelector('table');
			if (t) ro.observe(t);
		}
		return () => {
			el.removeEventListener('scroll', measure);
			ro.disconnect();
			if (rail) clear(el);
		};
	});
	function on() {
		if (!box) return;
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const behavior = calm ? 'auto' : 'smooth';
		if (rail) {
			if (more) box.scrollBy({ left: step, behavior });
			else box.scrollTo({ left: 0, behavior });
			return;
		}
		const first = box.querySelector('th');
		box.scrollBy({
			left: Math.max(160, box.clientWidth - (first?.offsetWidth ?? 0) - 48),
			behavior
		});
	}
</script>

{#if rail}
	{#if wide}
		<button
			type="button"
			class="rail"
			style:width="{railWidth}px"
			onclick={on}
			aria-label={more ? `More columns, ${hidden} out of sight` : 'Back to the first columns'}
		>
			<span class="turn" class:back={!more}><Icon name="chevron" size={16} stroke={2.4} /></span>
			<span class="words">{more ? 'More columns' : 'First columns'}</span>
			{#if more}<span class="n" aria-hidden="true">{hidden}</span>{/if}
		</button>
	{/if}
{:else if more}
	<button type="button" class="more" class:flush style:top="{top}px" onclick={on}>
		More columns
		<Icon name="chevron" size={16} stroke={2.4} />
	</button>
{/if}

<style>
	.more,
	.rail {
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
		.more:hover,
		.rail:hover {
			background: var(--accbg);
		}
		.more:active {
			transform: scale(0.97);
		}
		.more:focus-visible,
		.rail:focus-visible {
			outline: 3px solid var(--acc);
			outline-offset: -3px;
		}
		/* The rail: the grid's own right edge, full height, the words turned to read down it. */
		.rail {
			position: absolute;
			top: 0;
			right: 0;
			bottom: 0;
			z-index: 3;
			display: flex;
			flex-direction: column;
			align-items: center;
			gap: var(--s-2);
			padding: var(--s-4) 0;
			border: 0;
			border-left: 1px solid var(--ln2);
			border-radius: 0 var(--r-lg) var(--r-lg) 0;
			background: var(--sf2);
			box-shadow: var(--e-1);
			color: var(--acc);
			font: inherit;
			font-size: var(--t-sm);
			font-weight: var(--w-bold);
			cursor: pointer;
			transition: background-color var(--dur-1) var(--press);
		}
		.words {
			writing-mode: vertical-rl;
			white-space: nowrap;
		}
		.turn {
			display: grid;
		}
		.turn.back {
			transform: scaleX(-1);
		}
		.n {
			display: grid;
			place-items: center;
			min-width: 1.5rem; /* raw-ok: a count pill, one line of small text tall */
			height: 1.5rem; /* raw-ok: a count pill, one line of small text tall */
			border-radius: var(--r-pill);
			background: var(--sf);
			color: var(--ink2);
			font-size: var(--t-xs);
		}
		/* Whole columns only: one width for every column after the first, snapped as it scrolls. */
		:global([data-mc-rail]) {
			border-top-right-radius: 0;
			border-bottom-right-radius: 0;
			scroll-snap-type: x mandatory;
			scroll-padding-left: var(--mc-first);
		}
		:global([data-mc-rail] :is(th, td):not(:first-child)) {
			width: var(--mc-col);
			min-width: var(--mc-col);
			max-width: var(--mc-col);
			box-sizing: border-box;
		}
		:global([data-mc-rail] thead th:not(:first-child)) {
			scroll-snap-align: start;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.more,
		.rail {
			transition: none;
		}
		.more:active {
			transform: none;
		}
	}
</style>
