<script lang="ts">
	// The ten levels as one horizontal track: a plate, the title and the XP it needs under each,
	// yours outlined, reached ones in full, the rest dimmed. One row at every width; on a phone it
	// scrolls sideways (with your level brought into view). A plate, a word and a number: never
	// colour alone.
	import { onMount } from 'svelte';
	import LevelMark from './LevelMark.svelte';
	import { LEVELS } from '#lib/xp.js';

	let { level }: { level: number } = $props();
	let row = $state<HTMLElement>();

	onMount(() => {
		const here = row?.querySelector<HTMLElement>('[aria-current="step"]');
		if (row && here)
			row.scrollLeft = Math.max(0, here.offsetLeft - row.clientWidth / 2 + here.offsetWidth / 2);
	});
</script>

<ol class="ladder" bind:this={row}>
	{#each LEVELS as l (l.level)}
		<li
			class:reached={l.level <= level}
			class:here={l.level === level}
			aria-current={l.level === level ? 'step' : undefined}
			style:--h="var(--game-{l.hue})"
		>
			<LevelMark level={l.level} size={34} />
			<strong>{l.title}</strong>
			<small>
				{#if l.level === level}You are here{:else if l.level < level}Reached{:else}{l.at} XP{/if}
			</small>
		</li>
	{/each}
</ol>

<style>
	.ladder {
		list-style: none;
		margin: 0;
		padding: 0 0 var(--s-1);
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(6.5rem, 1fr);
		gap: var(--s-2);
		overflow-x: auto;
		scroll-snap-type: x proximity;
		scrollbar-width: thin;
	}
	li {
		scroll-snap-align: center;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--s-h);
		padding: var(--s-1);
		border-radius: var(--r-sm);
		text-align: center;
		line-height: var(--lh-tight);
		opacity: 0.7;
		transition:
			opacity var(--dur-2) var(--ease-out),
			background var(--dur-2) var(--ease-out);
	}
	li.reached {
		opacity: 1;
	}
	li.here {
		background: color-mix(in srgb, var(--h) 12%, var(--sf));
		--own-shadow: inset 0 0 0 2px var(--h);
		box-shadow: var(--own-shadow);
	}
	strong {
		font-size: var(--t-xs);
		min-height: 2.3em;
		display: flex;
		align-items: center;
	}
	small {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-variant-numeric: tabular-nums;
	}
	@media (prefers-reduced-motion: reduce) {
		li {
			transition: none;
		}
	}
</style>
