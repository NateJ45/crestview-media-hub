<script lang="ts">
	// Video review, the list (docs/REFERENCE.md "Video review"): one row per review across the panel, with
	// its version, open comments, last change and where it stands (a word chip, never colour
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

<svelte:head><title>Reviews · Social · Crestview Media Team</title></svelte:head>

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
		<ul class="rows" aria-label="Videos in review">
			{#each data.reviews as r (r.id)}
				<li>
					<a class="row" href="/my/social/reviews/{r.id}">
						<span class="tile" aria-hidden="true"><Icon name="video" size={20} /></span>
						<span class="name">{r.title}</span>
						<span class="meta ver">Version {r.versions}</span>
						<span class="meta open">
							{r.open === 0
								? 'No open comments'
								: r.open === 1
									? '1 open comment'
									: `${r.open} open comments`}
						</span>
						<span class="meta day">{shortDay(r.updatedAt.slice(0, 10))}</span>
						<span class="state">
							<StatusChip label={DECISION_WORDS[r.standing]} tone={tone[r.standing]} />
						</span>
						<span class="go" aria-hidden="true"><Icon name="chevron" size={18} /></span>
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
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring);
		overflow: hidden;
	}
	.rows > li + li {
		border-top: var(--ring-w-1) solid var(--ln);
	}
	/* A phone: the title, a line of facts, the state under them. From 720px one line of columns. */
	.row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		grid-template-areas:
			'tile name go'
			'tile ver go'
			'tile open go'
			'tile state go';
		align-items: center;
		gap: var(--s-h) var(--s-3);
		min-height: var(--row-phone);
		padding: var(--s-3) var(--card-pad);
		color: inherit;
		text-decoration: none;
	}
	.row:hover {
		background: var(--sf2);
	}
	.row:focus-visible {
		outline: var(--ring-w-2) solid var(--ring);
		outline-offset: calc(var(--ring-w-2) * -1);
	}
	.tile {
		grid-area: tile;
		align-self: start;
		display: grid;
		place-items: center;
		width: var(--s-10);
		height: var(--s-10);
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink2);
	}
	.name {
		grid-area: name;
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.meta {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.ver {
		grid-area: ver;
	}
	.open {
		grid-area: open;
	}
	.day {
		display: none;
		font-variant-numeric: tabular-nums;
	}
	.state {
		grid-area: state;
		margin-top: var(--s-1);
	}
	.go {
		grid-area: go;
		color: var(--ink3);
	}
	@media (min-width: 720px) {
		.row {
			grid-template-columns:
				auto minmax(0, 2fr) minmax(0, 0.6fr) minmax(0, 1fr) minmax(0, 0.6fr)
				minmax(0, 1.1fr) auto;
			grid-template-areas: 'tile name ver open day state go';
		}
		.tile {
			align-self: center;
		}
		.day {
			display: block;
			grid-area: day;
		}
		.state {
			margin-top: 0;
		}
	}
	.form {
		display: grid;
		gap: var(--s-3);
	}
</style>
