<script lang="ts">
	// A thin sky bar across the top while a page loads (docs/DESIGN.md "Feedback"). It waits
	// 150ms so quick changes never flash it, creeps towards 90% while waiting, and runs to the
	// end and fades when the page lands. Reduced motion: it just appears, then goes.
	import { navigating } from '$app/state';

	const DELAY = 150;
	let shown = $state(false);
	let done = $state(false);

	$effect(() => {
		if (navigating.to) {
			done = false;
			const root = document.documentElement;
			const t = setTimeout(() => {
				shown = true;
				// Read by the root layout: a page that kept the person waiting arrives sooner.
				root.dataset.wait = '';
			}, DELAY);
			return () => {
				clearTimeout(t);
				delete root.dataset.wait;
			};
		}
		if (shown) {
			done = true;
			const t = setTimeout(() => {
				shown = false;
				done = false;
			}, 220);
			return () => clearTimeout(t);
		}
	});
</script>

{#if shown}
	<div class="bar" class:done aria-hidden="true"><span></span></div>
{/if}

<style>
	.bar {
		position: fixed;
		inset: 0 0 auto 0;
		z-index: var(--z-tour);
		height: 3px;
		pointer-events: none;
	}
	span {
		display: block;
		height: 100%;
		background: var(--sky);
		transform-origin: 0 50%;
		transform: scaleX(0.9);
		animation: creep 8s cubic-bezier(0.1, 0.6, 0.2, 1) both;
		transition:
			transform var(--dur-2) var(--ease-out),
			opacity var(--dur-2) var(--ease-out) calc(var(--dur-stagger) * 3);
	}
	.done span {
		animation: none;
		transform: scaleX(1);
		opacity: 0;
	}
	@keyframes creep {
		from {
			transform: scaleX(0.08);
		}
		to {
			transform: scaleX(0.9);
		}
	}
</style>
