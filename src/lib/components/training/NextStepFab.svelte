<script lang="ts">
	// "Back to my next step": a floating pill that shows only while the next step of the path is
	// scrolled out of sight. One tap scrolls to it and puts focus on it. Never the only way to
	// the step (the track above the list opens it too). From 1024px only: under that the page's
	// docked ActionBar does this job (the paths page).
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import Icon from '#lib/components/Icon.svelte';

	let { stepId, onjump }: { stepId: string | null; onjump?: (id: string) => void } = $props();

	let away = $state<'above' | 'below' | null>(null);

	onMount(() => {
		let io: IntersectionObserver | undefined;
		const watch = () => {
			io?.disconnect();
			const el = stepId ? document.getElementById(`step-${stepId}`) : null;
			if (!el) {
				away = null;
				return;
			}
			io = new IntersectionObserver(
				([e]) => {
					away = e.isIntersecting ? null : e.boundingClientRect.top < 0 ? 'above' : 'below';
				},
				{ threshold: 0.1 }
			);
			io.observe(el);
		};
		watch();
		// The next step changes when you tick one: look again after the page settles.
		const t = setInterval(watch, 1500);
		return () => {
			io?.disconnect();
			clearInterval(t);
		};
	});

	function jump() {
		if (!stepId) return;
		if (onjump) return onjump(stepId);
		document.getElementById(`step-${stepId}`)?.scrollIntoView({ block: 'center' });
	}
</script>

{#if away && stepId}
	<button class="fab" type="button" onclick={jump} transition:fade={{ duration: 160 }}>
		<span class="a" class:down={away === 'below'}>
			<Icon name="arrow-right" size={18} stroke={2.4} />
		</span>
		Back to my next step
	</button>
{/if}

<style>
	.fab {
		position: fixed;
		z-index: var(--z-menu);
		left: 50%;
		bottom: calc(var(--above-bar) + var(--s-2));
		display: none;
		transform: translateX(-50%);
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		white-space: nowrap;
		padding: 0 var(--s-4);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--ink);
		color: var(--sf);
		font: inherit;
		font-weight: var(--w-bold);
		box-shadow: var(--e-2);
		cursor: pointer;
	}
	.fab:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	.a {
		display: inline-flex;
		transform: rotate(-90deg);
	}
	.a.down {
		transform: rotate(90deg);
	}
	@media (min-width: 1024px) {
		.fab {
			display: inline-flex;
			bottom: var(--s-6);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.fab {
			transition: none;
		}
	}
</style>
