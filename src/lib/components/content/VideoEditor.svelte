<script lang="ts">
	// A library video on its own page (/admin/media/<id>): the player with its still, the focal
	// point set on the still (the part that stays in view when a slot crops the video), and a
	// form to change the still (a library picture, a JPEG from this device, or none) that posts
	// to the page's `?/poster` action.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { Button, Card, Field } from '../ui/index.js';
	import FocalPicker from './FocalPicker.svelte';
	import { posterSmall } from '#lib/media-upload.js';

	let {
		src,
		poster,
		alt,
		width,
		height,
		duration,
		posterChoices,
		fx = $bindable(0.5),
		fy = $bindable(0.5),
		submit,
		disabled = false
	}: {
		src: string;
		poster: string | null;
		alt: string;
		width: number;
		height: number;
		duration: number | null;
		/** Library pictures that may be the still. */
		posterChoices: { id: string; alt: string }[];
		fx?: number;
		fy?: number;
		submit: SubmitFunction;
		disabled?: boolean;
	} = $props();

	let from = $state('library');
	let posterId = $state('');
	// The new still's small WebP copies, made as soon as it is picked and sent with it (2026-12-11).
	let smallCopies: [number, Blob][] = [];
	async function picked(e: Event) {
		const file = (e.currentTarget as HTMLInputElement).files?.[0];
		smallCopies = file ? await posterSmall(file) : [];
	}
	const sendWithSmall: SubmitFunction = (input) => {
		if (input.formData.get('from') === 'file')
			for (const [w, b] of smallCopies) input.formData.append(`poster-small-${w}`, b, `${w}.webp`);
		return submit(input);
	};
	const FROM = $derived([
		...(posterChoices.length ? [{ value: 'library', label: 'A picture from the library' }] : []),
		{ value: 'file', label: 'A JPEG from this device' },
		{ value: 'none', label: 'No still' }
	]);
	const pictures = $derived([
		{ value: '', label: 'Pick one' },
		...posterChoices.map((c) => ({ value: c.id, label: c.alt }))
	]);
</script>

<Card title="The video">
	<!-- Muted: public pages play it silently, and there is no speech to caption. -->
	<!-- svelte-ignore a11y_media_has_caption -->
	<video
		class="player"
		{src}
		poster={poster ?? undefined}
		controls
		muted
		playsinline
		preload="metadata"
		{width}
		{height}
	></video>
	<p class="adm-muted">
		{width} by {height}, {duration ?? 0} seconds. Public pages play it silently.
	</p>
	{#if poster}
		<p class="lab">Tap the still to set the part that stays in view</p>
		<FocalPicker
			src={poster}
			{alt}
			{width}
			{height}
			bind:fx
			bind:fy
			trim={{ left: 0, top: 0, right: 0, bottom: 0 }}
		/>
	{/if}
</Card>

<Card title="Still shown before it plays">
	<form
		class="poster"
		method="POST"
		action="?/poster"
		enctype="multipart/form-data"
		use:enhance={sendWithSmall}
	>
		<Field
			type="select"
			id="m-poster-from"
			name="from"
			label="Use"
			options={FROM}
			bind:value={from}
		/>
		{#if from === 'library'}
			<Field
				type="select"
				id="m-poster-id"
				name="posterId"
				label="Which picture"
				options={pictures}
				bind:value={posterId}
			/>
		{:else if from === 'file'}
			<Field id="m-poster-file" label="The still (JPEG)">
				{#snippet children(a)}
					<input
						class="input"
						type="file"
						name="poster"
						accept="image/jpeg"
						onchange={picked}
						{...a}
					/>
				{/snippet}
			</Field>
		{/if}
		<Button type="submit" variant="secondary" {disabled}>Change the still</Button>
	</form>
</Card>

<style>
	.player {
		display: block;
		width: 100%;
		height: auto;
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.lab {
		font-weight: var(--w-bold);
	}
	.poster {
		display: grid;
		gap: var(--s-3);
	}
</style>
