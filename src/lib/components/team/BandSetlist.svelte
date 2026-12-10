<script lang="ts">
	// The band's setlist for this Sunday on the AV page: a quiet fold, titles and keys only, read
	// only. Shown only while the band rota is on and a list exists (the load sends nothing else).
	// docs/DESIGN.md "This Sunday: the band's setlist".
	import { Button } from '../ui/index.js';
	import { expand } from '#lib/motion.js';
	import type { BandSetlistDay } from '#lib/server/band-this-sunday.js';

	let { days }: { days: BandSetlistDay[] } = $props();

	const uid = $props.id();
	let open = $state(false);
	const count = $derived(days.reduce((n, d) => n + d.songs.length, 0));
</script>

<section class="bs" aria-labelledby="bs-{uid}">
	<div class="bs-h">
		<h2 id="bs-{uid}">The band's songs</h2>
		{#if count}
			<Button
				variant="quiet"
				size="sm"
				icon={open ? 'arrow-up' : 'arrow-down'}
				aria-expanded={open}
				aria-controls="bs-body-{uid}"
				onclick={() => (open = !open)}
			>
				{open ? 'Hide' : `Show ${count} ${count === 1 ? 'song' : 'songs'}`}
			</Button>
		{/if}
	</div>
	{#each days as d (d.label)}
		{#if d.playlistUrl}
			<p class="bs-pl">
				<Button href={d.playlistUrl} variant="secondary" size="sm" icon="play">
					{d.label} playlist on Spotify
				</Button>
			</p>
		{/if}
	{/each}
	{#if open}
		<div id="bs-body-{uid}" class="bs-body" transition:expand>
			{#each days as d (d.label)}
				<h3>{d.label}</h3>
				<ol>
					{#each d.songs as s, i (i)}
						<li>{s.title}{s.songKey ? `, key ${s.songKey}` : ''}</li>
					{/each}
				</ol>
			{/each}
		</div>
	{/if}
</section>

<style>
	.bs {
		min-width: 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	.bs-h {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
	}
	.bs-pl {
		margin: var(--s-2) 0 0;
	}
	h2 {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	h3 {
		margin: var(--s-3) 0 var(--s-1);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	ol {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		padding-inline-start: var(--s-5);
	}
</style>
