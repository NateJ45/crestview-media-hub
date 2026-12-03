<script lang="ts">
	// Picks one clip for a video field, or a picture or a clip for a "photo or video" field:
	// the current choice as a thumbnail (the clip's still) with its description and length, and
	// "Choose a clip" opening a sheet of the clips a public page may show (ready library videos
	// only), plus "No clip". With `photos` it also offers "Choose a picture". Stores `media:<id>`,
	// or null when left empty (the page then uses its approved stills).
	import { Button } from '#lib/components/ui/index.js';
	import { rise } from '#lib/motion.js';
	import MediaChoiceSheet from '#lib/components/content/MediaChoiceSheet.svelte';
	import type { PhotoChoice, VideoChoice } from './+page.server.js';

	let {
		label,
		id,
		videos,
		photos = null,
		value,
		error = null,
		help = null,
		none = 'No clip: the page shows its approved pictures instead.',
		onpick
	}: {
		label: string;
		id: string;
		videos: VideoChoice[];
		/** Given for a "photo or video" field: the picture sheet is offered as well. */
		photos?: PhotoChoice[] | null;
		value: string | null;
		error?: string | null;
		help?: string | null;
		none?: string;
		onpick: (ref: string | null) => void;
	} = $props();

	let openClips = $state(false);
	let openPics = $state(false);
	const clip = $derived(value ? videos.find((v) => v.ref === value) : undefined);
	const pic = $derived(value && photos ? photos.find((p) => p.ref === value) : undefined);
	const thumb = $derived(clip ? clip.poster : (pic?.src ?? null));

	function pick(ref: string | null) {
		onpick(ref);
		openClips = false;
		openPics = false;
	}
</script>

<div
	class="vp"
	role="group"
	aria-labelledby="{id}-l"
	aria-describedby={error ? `${id}-err` : undefined}
>
	<p class="vp-l" id="{id}-l">{label}</p>
	{#if help}<p class="vp-m adm-muted">{help}</p>{/if}
	<div class="vp-now">
		{#if clip || pic}
			{#if thumb}<img src={thumb} alt="" width="96" height="64" loading="lazy" />{/if}
			<p class="vp-m">
				{clip ? clip.alt + (clip.length ? ` (${clip.length})` : '') : pic?.alt}
			</p>
		{:else if value}
			<p class="vp-m">This is not in the library any more, or is not ready. Choose another one.</p>
		{:else}
			<p class="vp-m adm-muted">{none}</p>
		{/if}
	</div>
	<div class="vp-act">
		<Button type="button" variant="secondary" onclick={() => (openClips = true)}>
			Choose a clip
		</Button>
		{#if photos}
			<Button type="button" variant="secondary" onclick={() => (openPics = true)}>
				Choose a picture
			</Button>
		{/if}
		{#if value}<Button type="button" variant="quiet" onclick={() => pick(null)}>
				No clip
			</Button>{/if}
	</div>
	{#if error}<p class="vp-m err" id="{id}-err" in:rise={{ duration: 160, y: 4 }}>{error}</p>{/if}
</div>

<MediaChoiceSheet
	bind:open={openClips}
	title="Choose a clip for “{label}”"
	items={videos.map((v) => ({
		ref: v.ref,
		src: v.poster,
		title: v.alt,
		meta: v.name + (v.length ? `, ${v.length}` : '')
	}))}
	{value}
	none="No clip"
	empty="No clips are ready for public pages yet. A clip is ready once it is described and its release is ticked in Pictures, with who approved it. You can leave this empty."
	onpick={pick}
/>
{#if photos}
	<MediaChoiceSheet
		bind:open={openPics}
		title="Choose a picture for “{label}”"
		items={photos.map((p) => ({ ref: p.ref, src: p.src, title: p.alt }))}
		{value}
		none="No picture"
		empty="No pictures are ready for public pages yet. A picture is ready once its release is ticked in Pictures, with who approved it."
		onpick={pick}
	/>
{/if}

<style>
	.vp {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-2);
	}
	.vp-l {
		margin: 0;
		font-weight: var(--w-bold);
	}
	.vp-m {
		margin: 0;
	}
	.vp-now,
	.vp-act {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.vp-act {
		flex-wrap: wrap;
	}
	img {
		object-fit: cover;
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.err {
		color: var(--badink);
		font-weight: var(--w-semi);
	}
</style>
