<script lang="ts">
	// "Who to look for" faces: one row per leader the public pages name (the AV leaders from
	// Setup C10 and the Creative leads), each with its picture or the drawn panel, and "Choose a
	// picture" opening the sheet of library pictures ready for public pages. Each row posts a
	// hidden `leaderPhoto_<name>` (empty = no picture), and `onchange` hears every pick (Hub
	// settings saves it at once). Pictures go in through Pictures first, with the release ticked
	// and who approved it.
	import MediaChoiceSheet from '#lib/components/content/MediaChoiceSheet.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import { Button } from '#lib/components/ui/index.js';

	type Choice = { ref: string; src: string; alt: string };
	let {
		names,
		photos,
		error = null,
		disabled = false,
		value = $bindable(),
		onchange
	}: {
		names: string[];
		photos: Choice[];
		error?: string | null;
		/** Nothing can be picked (a save is under way). */
		disabled?: boolean;
		value: Record<string, string>;
		/** Every pick, after `value` has changed. */
		onchange?: (next: Record<string, string>) => void;
	} = $props();

	let picking = $state<string | null>(null);
	let open = $state(false);
	const byRef = $derived(new Map(photos.map((p) => [p.ref, p])));

	function choose(name: string) {
		picking = name;
		open = true;
	}
	function pick(ref: string | null) {
		if (!picking) return;
		const next = { ...value };
		if (ref) next[picking] = ref;
		else delete next[picking];
		value = next;
		open = false;
		onchange?.(next);
	}
</script>

<ul class="rows">
	{#each names as name (name)}
		{@const now = value[name] ? byRef.get(value[name]) : undefined}
		<li>
			<span class="face" aria-hidden="true">
				{#if now}
					<img src={now.src} alt="" width="48" height="48" loading="lazy" />
				{:else}
					<PhotoPlaceholder icon="user" height="100%" />
				{/if}
			</span>
			<span class="what">
				<span class="name">{name}</span>
				<span class="adm-muted">
					{#if now}{now.alt}{:else if value[name]}That picture is not ready for public pages any
						more.{:else}No picture yet: a drawn panel shows.{/if}
				</span>
			</span>
			<input type="hidden" name="leaderPhoto_{name}" value={value[name] ?? ''} />
			<Button type="button" variant="secondary" {disabled} onclick={() => choose(name)}>
				Choose a picture<span class="visually-hidden"> for {name}</span>
			</Button>
		</li>
	{/each}
</ul>

{#if error}<p class="err" role="alert">{error}</p>{/if}

<MediaChoiceSheet
	bind:open
	title="Choose a picture for {picking ?? ''}"
	items={photos.map((p) => ({ ref: p.ref, src: p.src, title: p.alt }))}
	value={picking ? (value[picking] ?? null) : null}
	none="No picture"
	empty="No pictures are ready for public pages yet. Add the headshot in Pictures, tick its release and say who approved it."
	onpick={pick}
/>

<style>
	.rows {
		display: grid;
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-3);
		min-height: 48px;
	}
	.face {
		width: 48px;
		height: 48px;
		border-radius: 50%;
		overflow: hidden;
		background: var(--sf2);
	}
	.face img,
	.face :global(.ph) {
		display: block;
		width: 100%;
		height: 100%;
		min-height: 0;
		border-radius: 0;
		object-fit: cover;
	}
	.what {
		display: grid;
		min-width: 0;
	}
	.name {
		font-weight: var(--w-semi);
	}
	.err {
		margin: var(--s-2) 0 0;
		color: var(--badink);
		font-weight: var(--w-semi);
	}
	@media (max-width: 479.98px) {
		li {
			grid-template-columns: auto minmax(0, 1fr);
		}
		li > :global(:last-child) {
			grid-column: 1 / -1;
		}
	}
</style>
