<script lang="ts">
	// The ten levels as a ladder: reached ones in full, yours outlined, the rest dimmed with the
	// XP they need. Each is a plate, a title and a word, never colour alone.
	import LevelMark from './LevelMark.svelte';
	import { LEVELS } from '#lib/xp.js';

	let { level }: { level: number } = $props();
</script>

<ol class="ladder">
	{#each LEVELS as l (l.level)}
		<li
			class:reached={l.level <= level}
			class:here={l.level === level}
			style:--h="var(--g-{l.hue})"
		>
			<LevelMark level={l.level} size={44} />
			<span class="t">
				<strong>{l.title}</strong>
				<small>
					{#if l.level === level}You are here{:else if l.level < level}Reached{:else}{l.at} XP{/if}
				</small>
			</span>
		</li>
	{/each}
</ol>

<style>
	.ladder {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
		gap: var(--s-3);
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		opacity: 0.72;
		transition:
			opacity var(--dur-2) var(--ease-out),
			background var(--dur-2) var(--ease-out);
	}
	li.reached {
		opacity: 1;
	}
	li.here {
		background: color-mix(in srgb, var(--h) 12%, var(--sf));
		box-shadow: inset 0 0 0 2px var(--h);
	}
	.t {
		display: flex;
		flex-direction: column;
		line-height: 1.2;
		min-width: 0;
	}
	small {
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	@media (prefers-reduced-motion: reduce) {
		li {
			transition: none;
		}
	}
</style>
