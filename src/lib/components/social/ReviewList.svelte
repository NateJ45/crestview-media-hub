<script lang="ts">
	// Video review, the list (docs/REFERENCE.md "Video review"): reviews as rows with where each stands (an
	// icon-free word chip, never colour alone), and one card to start a new one from an MP4.
	import { enhance } from '$app/forms';
	import Notice from '#lib/components/content/Notice.svelte';
	import SocialTabs from '#lib/components/social/SocialTabs.svelte';
	import { Badge, Button, Card, EmptyState, Field, PageHeader } from '#lib/components/ui/index.js';
	import { DECISION_CHIP } from '#lib/video-review.js';
	import { shortDay } from '#lib/search/dates.js';
	import type { ActionData, PageData } from '../../../routes/(team)/my/social/reviews/$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	let title = $state('');
	let busy = $state(false);
	const tone = { pending: 'neutral', approved: 'ok', changes: 'warn' } as const;
</script>

<svelte:head><title>Reviews · Social · Crestview Media Team</title></svelte:head>

<div class="page-wrap">
	<PageHeader
		title="Reviews"
		lede="Watch an edited video before it is posted. Comment on the exact moment, and a leader says when it is good to go."
	/>

	<SocialTabs current="/my/social/reviews" canManage={data.canManage} />

	<div class="cols">
		<Card title="Videos in review" sem="social-reviews" level={2}>
			{#if data.reviews.length === 0}
				<EmptyState title="Nothing in review" icon="video" compact>
					Add a video and the team can watch it and leave comments.
				</EmptyState>
			{:else}
				<ul class="rows">
					{#each data.reviews as r (r.id)}
						<li>
							<a class="row" href="/my/social/reviews/{r.id}">
								<span class="name">{r.title}</span>
								<span class="meta">
									Version {r.versions}
									{#if r.open > 0}
										· {r.open === 1 ? '1 open comment' : `${r.open} open comments`}
									{/if}
									· {shortDay(r.updatedAt.slice(0, 10))}
								</span>
								<Badge tone={tone[r.standing]}>{DECISION_CHIP[r.standing]}</Badge>
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		</Card>

		<Card title="Add a video" sem="social-reviews" level={2}>
			{#if form?.message}<Notice>{form.message}</Notice>{/if}
			<form
				method="POST"
				action="?/start"
				enctype="multipart/form-data"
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
				<Field
					label="Video (MP4, up to 20 MB)"
					id="rv-video"
					hint="Only the Creative team can watch it. It is never shown on a public page."
				>
					{#snippet children(a)}
						<input class="input" type="file" name="video" accept="video/mp4" required {...a} />
					{/snippet}
				</Field>
				<Button type="submit" {busy} busyLabel="Adding">Start review</Button>
			</form>
		</Card>
	</div>
</div>

<style>
	.cols {
		display: grid;
		gap: var(--gutter);
		align-items: start;
	}
	@media (min-width: 1024px) {
		.cols {
			grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		}
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: var(--s-h) var(--s-3);
		align-items: center;
		min-height: var(--row-list);
		padding: var(--s-2) 0;
		border-bottom: 1px solid var(--ln);
		color: inherit;
		text-decoration: none;
	}
	.name {
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.meta {
		grid-column: 1;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.row :global(.badge) {
		grid-column: 2;
		grid-row: 1 / span 2;
	}
	.row:hover .name {
		text-decoration: underline;
	}
	form {
		display: grid;
		gap: var(--s-3);
	}
</style>
