<script lang="ts">
	import { churchDay } from '#lib/church-clock.js';
	// Video review, the list (docs/REFERENCE.md "Video review"): a grid of video cards, each with its
	// first frame, version, open comments, last change and where it stands (a word chip, never colour
	// alone). "Add a video" is the page's one job: it opens a sheet with the upload form.
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import SocialTabs from '#lib/components/social/SocialTabs.svelte';
	import {
		Button,
		EmptyState,
		Field,
		PageHeader,
		Sheet,
		StatusChip
	} from '#lib/components/ui/index.js';
	import { DECISION_WORDS } from '#lib/video-review.js';
	import { shortDay } from '#lib/search/dates.js';
	import type { ActionData, PageData } from '../../../routes/(team)/my/social/reviews/$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	let title = $state('');
	let busy = $state(false);
	// A refused upload comes back with a message: keep the sheet open so it is read.
	let adding = $state(untrack(() => !!form?.message));
	const tone = { pending: 'neutral', approved: 'ok', changes: 'warn' } as const;
	const n = $derived(data.reviews.length);
	const waiting = $derived(data.reviews.filter((r) => r.standing === 'pending').length);
	const status = $derived(
		n
			? `${n} ${n === 1 ? 'video' : 'videos'} in review${waiting ? ` · ${waiting} waiting for a look` : ''}`
			: undefined
	);
</script>

<svelte:head><title>Reviews · Social · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col fill col">
	<PageHeader
		title="Reviews"
		{status}
		lede="Watch an edited video before it is posted. Comment on the exact moment, and a leader says when it is good to go."
		primary={{ label: 'Add a video', icon: 'plus', onclick: () => (adding = true) }}
	/>

	<SocialTabs current="/my/social/reviews" canManage={data.canManage} />

	{#if n === 0}
		<div class="empty">
			<EmptyState title="Nothing in review" icon="video" kind="first">
				Add an edited video and the team can watch it and comment on the exact moment.
				{#snippet action()}
					<!-- A phone already has this button docked at the foot: never draw it twice. -->
					<span class="from-640">
						<Button icon="plus" onclick={() => (adding = true)}>Add a video</Button>
					</span>
				{/snippet}
			</EmptyState>
		</div>
	{:else}
		<ul class="grid" aria-label="Videos in review">
			{#each data.reviews as r (r.id)}
				<li>
					<a class="card" href="/my/social/reviews/{r.id}">
						<span class="thumb" aria-hidden="true">
							{#if r.src}
								<video src="{r.src}#t=0.5" preload="metadata" muted playsinline tabindex="-1"
								></video>
							{/if}
							<span class="play"><Icon name="play" size={20} stroke={2.4} /></span>
							<span class="ver">V{r.versions}</span>
						</span>
						<span class="body">
							<span class="name" title={r.title}>{r.title}</span>
							<span class="meta">
								{r.open === 0
									? 'No open comments'
									: r.open === 1
										? '1 open comment'
										: `${r.open} open comments`}
								<span aria-hidden="true">·</span>
								{shortDay(churchDay(r.updatedAt))}
							</span>
							<span class="state">
								<StatusChip label={DECISION_WORDS[r.standing]} tone={tone[r.standing]} />
								<span class="visually-hidden">, version {r.versions}</span>
							</span>
						</span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<Sheet
	bind:open={adding}
	title="Add a video"
	subtitle="Only the Creative team can watch it. It is never shown on a public page."
	width="narrow"
>
	{#if form?.message}<Notice>{form.message}</Notice>{/if}
	<form
		method="POST"
		action="?/start"
		enctype="multipart/form-data"
		class="form"
		use:enhance={() => {
			busy = true;
			return async ({ update }) => {
				await update({ reset: false });
				busy = false;
			};
		}}
	>
		<Field label="Title" id="rv-title" bind:value={title} name="title" max={120} />
		<Field
			label="What should people look for?"
			id="rv-note"
			type="textarea"
			name="note"
			max={600}
			optional
		/>
		<Field label="Video (MP4, up to 20 MB)" id="rv-video">
			{#snippet children(a)}
				<input class="input" type="file" name="video" accept="video/mp4" required {...a} />
			{/snippet}
		</Field>
		<div><Button type="submit" {busy} busyLabel="Adding">Start review</Button></div>
	</form>
</Sheet>

<style>
	.from-640 {
		display: none;
	}
	@media (min-width: 640px) {
		.from-640 {
			display: contents;
		}
	}
	.col {
		display: flex;
		flex-direction: column;
	}
	.empty {
		flex: 1 1 auto;
		display: grid;
		place-items: center;
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring);
		padding: var(--s-8) var(--s-4);
	}
	/* A grid of video cards (like a review tool's project view): the first frame on a 16:9 dark
	   tile with the version in its corner, then the title, comments and day, then the state chip. */
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
		gap: var(--gutter);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.card {
		display: grid;
		grid-template-rows: auto 1fr;
		height: 100%;
		border-radius: var(--r-lg);
		background: var(--card);
		box-shadow: var(--ring);
		overflow: hidden;
		color: inherit;
		text-decoration: none;
		transition: box-shadow var(--dur-2) var(--ease-out);
	}
	.card:hover {
		box-shadow: var(--elev-lifted);
	}
	.card:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-1);
	}
	.thumb {
		position: relative;
		display: grid;
		place-items: center;
		aspect-ratio: 16 / 9;
		background: var(--black);
	}
	.thumb video {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		pointer-events: none;
	}
	.play {
		position: relative;
		display: grid;
		place-items: center;
		width: var(--btn-h);
		height: var(--btn-h);
		border-radius: var(--r-pill);
		background: var(--scrim);
		color: var(--white);
	}
	.ver {
		position: absolute;
		top: var(--s-2);
		left: var(--s-2);
		padding: 0 var(--s-2);
		border-radius: var(--r-xs);
		background: var(--scrim);
		color: var(--white);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.body {
		display: grid;
		align-content: start;
		gap: var(--s-1);
		padding: var(--s-3) var(--s-4) var(--s-4);
	}
	.name {
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
	}
	.meta {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	.state {
		margin-top: var(--s-1);
	}
	.form {
		display: grid;
		gap: var(--s-3);
	}
</style>
