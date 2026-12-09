<script lang="ts">
	// The "Cover picture" field of the team news editor: the chosen picture (or a note that the
	// post will show a drawn panel), Change, Remove and "Add a new picture", and the "Nobody is in
	// this picture" tick when a cover is set. The picker is the Sunday prep one (MediaChoiceSheet
	// over `prepChoices`); a new picture goes through the media library's own upload
	// (MediaUpload, picture only, staying on this page). The rule itself is checked on the server
	// (server/news-cover.ts); this only shows its words beside the field. The field sits inside
	// the editor's <form>, so it never draws the upload itself (MediaUpload is a <form>, and a form
	// inside a form breaks the page as it loads): it only sets `adding`, and the page draws
	// NewsCoverUpload after its form closes.
	import { Button, Field } from '#lib/components/ui/index.js';
	import MediaChoiceSheet, { type MediaChoice } from './MediaChoiceSheet.svelte';
	import Notice from './Notice.svelte';

	let {
		cover = $bindable(''),
		noPeople = $bindable(false),
		choices,
		canUpload,
		adding = $bindable(false),
		error = null
	}: {
		cover: string;
		noPeople: boolean;
		choices: MediaChoice[];
		canUpload: boolean;
		/** Opens the upload sheet, which the page draws outside its form. */
		adding?: boolean;
		error?: string | null;
	} = $props();

	let pickOpen = $state(false);
	const picked = $derived(choices.find((c) => c.ref === cover));
</script>

<div class="cover" role="group" aria-labelledby="news-cover-label">
	<input type="hidden" name="cover" value={cover} />
	<input type="hidden" name="coverNoPeople" value={cover && noPeople ? '1' : '0'} />
	<span class="lbl" id="news-cover-label">Cover picture</span>
	<div class="row">
		{#if picked?.src}
			<img class="thumb" src={picked.src} alt="" />
		{:else if cover}
			<span class="thumb" aria-hidden="true"></span>
		{/if}
		<span class="name">
			{cover
				? (picked?.title ?? 'A picture from the library')
				: 'None. The post shows a drawn panel in its team colour.'}
		</span>
		<Button type="button" variant="secondary" size="sm" onclick={() => (pickOpen = true)}>
			{cover ? 'Change' : 'Choose a picture'}
		</Button>
		{#if cover}
			<Button
				type="button"
				variant="quiet"
				size="sm"
				onclick={() => {
					cover = '';
					noPeople = false;
				}}
			>
				Remove
			</Button>
		{/if}
		{#if canUpload}
			<Button type="button" variant="quiet" size="sm" onclick={() => (adding = true)}>
				Add a new picture
			</Button>
		{/if}
	</div>
	{#if cover}
		<Field
			type="checkbox"
			label="Nobody is in this picture"
			id="news-cover-nopeople"
			bind:checked={noPeople}
			hint="Needed only when the picture has no release on file. A picture with people in it needs its release."
		/>
	{/if}
	{#if error}<Notice bad>{error}</Notice>{/if}
</div>

<MediaChoiceSheet
	bind:open={pickOpen}
	title="Choose the cover picture"
	items={choices}
	value={cover || null}
	none="No cover"
	empty="No pictures in the library yet. Add a new picture here, or in the media library."
	onpick={(ref) => {
		cover = ref ?? '';
		if (!ref) noPeople = false;
		pickOpen = false;
	}}
/>

<style>
	.cover {
		display: grid;
		gap: var(--s-2);
	}
	.lbl {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
	}
	.thumb {
		flex: none;
		width: var(--s-16);
		height: var(--s-16);
		border-radius: var(--r-sm);
		background: var(--sf2);
		object-fit: cover;
	}
	.name {
		flex: 1 1 12rem;
		min-width: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
</style>
