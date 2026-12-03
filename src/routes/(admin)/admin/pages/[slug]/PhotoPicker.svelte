<script lang="ts">
	// Picks one picture for a photo field or the share picture: the current one as a
	// thumbnail with its description, and "Choose a picture" opening a sheet of the pictures
	// a public page may show (ready library pictures, with the hub's own approved photos the
	// page already uses), plus "No picture". Stores `media:<id>`, or null for the drawn panel.
	import { Button } from '#lib/components/ui/index.js';
	import { rise } from '#lib/motion.js';
	import MediaChoiceSheet from '#lib/components/content/MediaChoiceSheet.svelte';
	import type { PhotoChoice } from './+page.server.js';

	let {
		label,
		id,
		photos,
		value,
		error = null,
		none = 'No picture: a drawn panel in the job colour shows instead.',
		onpick
	}: {
		label: string;
		id: string;
		photos: PhotoChoice[];
		value: string | null;
		error?: string | null;
		none?: string;
		onpick: (ref: string | null) => void;
	} = $props();

	let open = $state(false);
	const current = $derived(value ? photos.find((p) => p.ref === value) : undefined);

	function pick(ref: string | null) {
		onpick(ref);
		open = false;
	}
</script>

<div class="pp" role="group" aria-labelledby="{id}-l">
	<p class="pp-l" id="{id}-l">{label}</p>
	<div class="pp-now">
		{#if current}
			<img src={current.src} alt="" width="96" height="64" loading="lazy" />
			<p>{current.alt}</p>
		{:else if value}
			<p>A picture that is not in the library any more. Choose another one.</p>
		{:else}
			<p class="adm-muted">{none}</p>
		{/if}
	</div>
	<Button type="button" variant="secondary" onclick={() => (open = true)}>Choose a picture</Button>
	{#if error}<p class="err" id="{id}-err" in:rise={{ duration: 160, y: 4 }}>{error}</p>{/if}
</div>

<MediaChoiceSheet
	bind:open
	title="Choose a picture for “{label}”"
	items={photos.map((p) => ({ ref: p.ref, src: p.src, title: p.alt }))}
	{value}
	none="No picture"
	empty="No pictures are ready for public pages yet. A picture is ready once its release is ticked in Pictures, with who approved it."
	onpick={pick}
/>

<style>
	.pp {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-2);
	}
	.pp-l,
	.pp-now p {
		margin: 0;
	}
	.pp-l {
		font-weight: var(--w-bold);
	}
	.pp-now {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	img {
		object-fit: cover;
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.err {
		margin: 0;
		color: var(--badink);
		font-weight: var(--w-semi);
	}
</style>
