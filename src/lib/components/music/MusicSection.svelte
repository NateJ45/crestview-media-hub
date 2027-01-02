<script lang="ts">
	// All the music for one service, under its order: each song with its files, then what belongs to
	// the whole service (docs/FEATURE-RULES.md "Music files"). What a person may not open never
	// reached the page. A leader adds music to a song from the song itself, and to the whole service here.
	import { onDestroy } from 'svelte';
	import { Button } from '#lib/components/ui/index.js';
	import type { ServiceMusic } from '#lib/music.js';
	import { servicePanel, type PanelContent } from '../service/service-panel.svelte.js';
	import type MusicEdit from './MusicEdit.svelte';
	import MusicList from './MusicList.svelte';

	let {
		music,
		items,
		service,
		words,
		date,
		manage = null,
		editing = false
	}: {
		music: ServiceMusic;
		/** The items of the order on screen, in order. */
		items: { id: string; title: string }[];
		service: { serviceId: string; service: string };
		/** "Contemporary, 9:00 am". */
		words: string;
		date: string;
		/** May add music: the form for it, which only a leader's page brings. */
		manage?: typeof MusicEdit | null;
		/** The order is open to change, so a song can take files. */
		editing?: boolean;
	} = $props();

	const songs = $derived(items.filter((i) => music.items[i.id]?.length));
	const any = $derived(songs.length > 0 || music.whole.length > 0);

	const panel: PanelContent = {
		title: 'Music for the whole service',
		get subtitle() {
			return words;
		},
		get body() {
			return body;
		}
	};
	onDestroy(() => {
		if (servicePanel.content === panel) servicePanel.close();
	});
</script>

{#snippet body()}
	{#if manage}
		{@const Edit = manage}
		<Edit
			{date}
			serviceId={service.serviceId}
			service={service.service}
			name={words}
			files={music.whole}
		/>
	{/if}
{/snippet}

{#if any || manage}
	<section class="music" id="music" aria-labelledby="music-h">
		<div class="head">
			<h2 id="music-h">Music</h2>
			{#if manage}
				<Button variant="quiet" size="sm" icon="plus" onclick={() => servicePanel.show(panel)}>
					Add for the whole service
				</Button>
			{/if}
		</div>
		{#each songs as s (s.id)}
			<div>
				<h3>{s.title}</h3>
				<MusicList files={music.items[s.id]} song={s.title} label="Music for {s.title}" />
			</div>
		{/each}
		{#if music.whole.length}
			<div>
				<h3>For the whole service</h3>
				<MusicList files={music.whole} song={words} label="Music for the whole service" />
			</div>
		{/if}
		{#if !any}
			<p>
				{editing
					? 'Open a song in the order to add its charts, lyrics and recordings.'
					: 'Nothing yet. Change the order here first, then add music to its songs.'}
			</p>
		{/if}
	</section>
{/if}

<style>
	.music {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	.music > div {
		min-width: 0;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-1) var(--s-4);
	}
	h2,
	h3,
	p {
		margin: 0;
	}
	h2 {
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		letter-spacing: var(--track-head);
	}
	h3 {
		font-size: var(--t-base);
		font-weight: var(--w-bold);
		overflow-wrap: anywhere;
	}
	p {
		color: var(--ink2);
	}
</style>
