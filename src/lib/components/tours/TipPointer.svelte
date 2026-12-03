<script lang="ts">
	// A one-off tip: a small pointer beside something easy to miss. It dims nothing, takes no
	// focus and goes on its close button, on using the thing, or on leaving the page.
	import { onMount, tick, untrack } from 'svelte';
	import IconButton from '../ui/IconButton.svelte';
	import Icon from '../Icon.svelte';
	import { appear, leave } from '#lib/motion.js';
	import { overlays } from '#lib/overlays.svelte.js';
	import { placeClear, type Placed } from '#lib/tours/place.js';
	import {
		busyScreen,
		contentRects,
		findTarget,
		inChrome,
		offerShowing,
		onAir,
		rectOf,
		screenNow
	} from '#lib/tours/screen.js';
	import type { Tip } from '#lib/tours/types.js';

	let {
		tip,
		onclose,
		onshown
	}: { tip: Tip; onclose: (by: 'button' | 'use' | 'skip') => void; onshown: () => void } = $props();

	// The parent sets `tip` to null the moment it closes, while this one is still leaving (and a
	// frame may still be queued): keep the tip this was made for.
	const spec = untrack(() => tip);

	let el = $state<HTMLElement>();
	let at = $state<{ x: number; y: number; side: Placed['side']; point: number } | null>(null);
	let away = $state(false);
	let shown = false;

	// The browser's top layer sits above every stacking context on the page.
	function topLayer(node: HTMLElement) {
		node.showPopover();
	}

	// A tip is an invitation in the overlay queue: it waits for a toast or a tour step, and a
	// moment waits for it.
	const yielding = $derived(overlays.visible !== 'invite');
	onMount(() => overlays.claim('invite'));

	onMount(() => {
		let frame = 0;
		let target: HTMLElement | null = null;
		const used = () => onclose('use');
		const follow = () => {
			frame = requestAnimationFrame(follow);
			const found = findTarget(spec.target);
			if (found !== target) {
				target?.removeEventListener('click', used, true);
				target = found;
				target?.addEventListener('click', used, true);
			}
			const s = screenNow();
			const r = target ? rectOf(target) : null;
			// Scrolled out of sight (never true of the rail or the tab bar, which stay put).
			const gone = !r || (!inChrome(target!) && (r.y + r.h < s.top || r.y > s.h - s.bottom));
			away = gone || busyScreen() || onAir() || offerShowing();
			if (!r || gone || !el) return;
			const p = placeClear(
				r,
				{ w: el.offsetWidth, h: el.offsetHeight },
				s,
				spec.place ?? 'bottom',
				contentRects(target!)
			);
			// Every side lands on a header or control: skip it, never draw it over work.
			if (!p) {
				if (!shown) return onclose('skip');
				away = true;
				return;
			}
			if (!shown) {
				shown = true;
				onshown();
			}
			// The arrow points at the middle of the target.
			const mid =
				p.side === 'left' || p.side === 'right' ? r.y + r.h / 2 - p.y : r.x + r.w / 2 - p.x;
			const next = { x: p.x, y: p.y, side: p.side, point: Math.round(mid) };
			if (JSON.stringify(next) !== JSON.stringify(at)) at = next;
		};
		const esc = (e: KeyboardEvent) => e.key === 'Escape' && !busyScreen() && onclose('button');
		void tick().then(follow);
		window.addEventListener('keydown', esc);
		return () => {
			cancelAnimationFrame(frame);
			target?.removeEventListener('click', used, true);
			window.removeEventListener('keydown', esc);
		};
	});
</script>

<aside
	bind:this={el}
	popover="manual"
	use:topLayer
	class="tip"
	class:away={away || yielding}
	class:placed={!!at}
	data-tour-own
	data-tour-tip
	data-side={at?.side}
	role="status"
	style="left:{at?.x ?? 0}px;top:{at?.y ?? 0}px;--point:{at?.point ?? 0}px"
	in:appear
	out:leave
>
	<span class="ic" aria-hidden="true"><Icon name="info" size={18} stroke={2.4} /></span>
	<p><strong>{spec.title}</strong> {spec.body}</p>
	<IconButton icon="close" label="Close tip" onclick={() => onclose('button')} />
</aside>

<style>
	.tip {
		position: fixed;
		inset: auto;
		margin: 0;
		border: 0;
		overflow: visible;
		z-index: var(--z-overlay);
		display: flex;
		align-items: flex-start;
		gap: var(--s-2);
		width: max-content;
		max-width: min(18rem, calc(100vw - 16px));
		padding: var(--s-2) var(--s-2) var(--s-2) var(--s-3);
		border-radius: var(--r-lg);
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--ring-acc), var(--e-3);
		font-size: var(--t-sm);
		visibility: hidden;
	}
	.tip.placed {
		visibility: visible;
	}
	.tip.away {
		visibility: hidden;
	}
	/* Fades in once it is placed and out when it steps away (DESIGN.md "Motion"). */
	@media (prefers-reduced-motion: no-preference) {
		.tip {
			opacity: 0;
			transition:
				opacity var(--dur-swap) var(--ease-out),
				visibility 0s linear var(--dur-swap);
		}
		.tip.placed {
			opacity: 1;
			transition:
				opacity var(--dur-swap) var(--ease-out),
				visibility 0s;
		}
		.tip.away {
			opacity: 0;
			transition:
				opacity var(--dur-1) var(--press),
				visibility 0s linear var(--dur-1);
		}
	}
	.tip::before {
		content: '';
		position: absolute;
		width: 10px;
		height: 10px;
		background: var(--acc);
		transform: rotate(45deg);
	}
	.tip[data-side='bottom']::before {
		top: calc(var(--s-1) * -1);
		left: clamp(var(--s-3), calc(var(--point) - var(--s-1h)), calc(100% - var(--s-6)));
	}
	.tip[data-side='top']::before {
		bottom: calc(var(--s-1) * -1);
		left: clamp(var(--s-3), calc(var(--point) - var(--s-1h)), calc(100% - var(--s-6)));
	}
	.tip[data-side='right']::before {
		left: calc(var(--s-1) * -1);
		top: clamp(var(--s-2h), calc(var(--point) - var(--s-1h)), calc(100% - var(--s-5)));
	}
	.tip[data-side='left']::before {
		right: calc(var(--s-1) * -1);
		top: clamp(var(--s-2h), calc(var(--point) - var(--s-1h)), calc(100% - var(--s-5)));
	}
	.ic {
		display: inline-flex;
		flex: none;
		margin-top: var(--s-2);
		color: var(--acc);
	}
	p {
		margin: 0;
		padding-block: var(--s-1h);
		line-height: var(--lh-body);
	}
	strong {
		display: block;
	}
</style>
