<script lang="ts">
	// A coordinator's read-only view of one person's level and badges. One person at a time;
	// there is no list of people by XP anywhere.
	import BadgeEmblem from './BadgeEmblem.svelte';
	import LevelMark from './LevelMark.svelte';
	import { badgeById } from '#lib/badges.js';

	let { level, title, earned }: { level: number; title: string; earned: string[] } = $props();
</script>

<div class="gl">
	<LevelMark {level} size={44} />
	<p><strong>Level {level}, {title}</strong></p>
</div>
{#if earned.length}
	<ul class="gb">
		{#each earned as id (id)}
			{@const b = badgeById(id)}
			{#if b}<li><BadgeEmblem badge={b} size={32} /><span>{b.name}</span></li>{/if}
		{/each}
	</ul>
{:else}
	<p class="gn">No badges yet.</p>
{/if}

<style>
	.gl {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.gl p,
	.gn {
		margin: 0;
	}
	.gb {
		list-style: none;
		margin: var(--s-3) 0 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
		gap: var(--s-2);
		font-size: var(--t-sm);
	}
	.gb li {
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
</style>
