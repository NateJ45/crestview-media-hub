<script lang="ts">
	// The coordinators' list of help cards: one card each, the drafts marked, archived ones in
	// their own view.
	import { fade } from 'svelte/transition';
	import { enhance } from '$app/forms';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		Badge,
		Button,
		Card,
		EmptyState,
		Segmented,
		StatusChip
	} from '#lib/components/ui/index.js';
	import { jobWords, type GearJob } from '#lib/gear.js';
	import { listFlip, prefersReducedMotion } from '#lib/motion.js';

	interface Row {
		slug: string;
		title: string;
		job: GearJob | '';
		steps: number;
		draft: boolean;
		archived: boolean;
		updatedBy: string | null;
	}

	let { cards, message = null }: { cards: Row[]; message?: string | null } = $props();

	let view = $state('live');
	const shown = $derived(cards.filter((c) => c.archived === (view === 'archived')));
	const live = $derived(cards.filter((c) => !c.archived));
	const drafts = $derived(live.filter((c) => c.draft).length);
	const status = $derived(
		`${live.length} cards, ${drafts} still ${drafts === 1 ? 'a draft' : 'drafts'} to check.`
	);
</script>

<ContentHeader {status}>
	{#snippet primary()}
		<Button href="/admin/panic/new" icon="plus">New card</Button>
		<Button href="/my/help" variant="secondary" icon="external">See what operators see</Button>
	{/snippet}
</ContentHeader>

{#if message}<Notice>{message}</Notice>{/if}

<Segmented
	options={[
		{ value: 'live', label: 'In use' },
		{ value: 'archived', label: 'Archived' }
	]}
	bind:value={view}
	name="panic-view"
	legend="Which cards"
/>

{#if shown.length === 0}
	<Card><EmptyState icon="bulb" title="Nothing here" /></Card>
{:else}
	<ul data-tour="panic-list">
		{#each shown as c (c.slug)}
			<li animate:listFlip in:fade={{ duration: prefersReducedMotion() ? 0 : 160 }}>
				<Card as="article" label={c.title} job={c.job || undefined}>
					<h2>{c.title}</h2>
					<p class="meta">
						<Badge tone={c.job || 'neutral'} dot>{jobWords(c.job)}</Badge>
						<span>{c.steps} {c.steps === 1 ? 'step' : 'steps'}</span>
						{#if c.draft}
							<StatusChip state="state-draft-to-check" />
						{:else if c.updatedBy}
							<span>Checked by {c.updatedBy}</span>
						{/if}
					</p>
					<div class="acts">
						{#if c.archived}
							<form method="post" action="?/unarchive" use:enhance>
								<input type="hidden" name="slug" value={c.slug} />
								<Button type="submit" size="sm" variant="secondary">Bring back</Button>
							</form>
						{:else}
							<Button href="/admin/panic/{c.slug}" size="sm" variant="secondary" icon="edit">
								{c.draft ? 'Check and edit' : 'Edit'}
							</Button>
							<form method="post" action="?/archive" use:enhance>
								<input type="hidden" name="slug" value={c.slug} />
								<Button type="submit" size="sm" variant="quiet">Archive</Button>
							</form>
						{/if}
					</div>
				</Card>
			</li>
		{/each}
	</ul>
{/if}

<style>
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
		gap: var(--gutter);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		min-width: 0;
	}
	h2 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	.meta,
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		margin: 0;
	}
	.meta {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.acts {
		margin-top: auto;
	}
</style>
