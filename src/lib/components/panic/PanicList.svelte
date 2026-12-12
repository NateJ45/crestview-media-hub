<script lang="ts">
	// The leaders' list of help cards: one toolbar (counted views, then a search over what is
	// wrong) and one card each. A draft that came with the hub says so and leads with "Check
	// and edit"; archived cards are a view, each with "Bring back".
	import { fade } from 'svelte/transition';
	import { enhance } from '$app/forms';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		Badge,
		Button,
		Card,
		Chip,
		ChipRow,
		EmptyState,
		Field,
		StatusChip,
		Toolbar,
		StatusKey
	} from '#lib/components/ui/index.js';
	import { DRAFT_KEY } from '#lib/status-keys.js';
	import { jobWords, type GearJob } from '#lib/gear.js';
	import { listFlip, prefersReducedMotion } from '#lib/motion.js';
	import { contextMenu } from '#lib/components/ui/context-menu.svelte.js';
	import { menuAction } from '#lib/forms/enhance.js';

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

	type View = 'live' | 'drafts' | 'archived';
	let view = $state<View>('live');
	let query = $state('');
	const live = $derived(cards.filter((c) => !c.archived));
	const counts = $derived({
		live: live.length,
		drafts: live.filter((c) => c.draft).length,
		archived: cards.length - live.length
	});
	const q = $derived(query.trim().toLowerCase());
	const shown = $derived(
		(view === 'archived'
			? cards.filter((c) => c.archived)
			: view === 'drafts'
				? live.filter((c) => c.draft)
				: live
		).filter((c) => !q || `${c.title} ${jobWords(c.job)}`.toLowerCase().includes(q))
	);
	const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
	const status = $derived(
		`${plural(counts.live, 'card')}${
			counts.drafts
				? `: ${counts.drafts === counts.live ? 'all' : counts.drafts} still ${counts.drafts === 1 ? 'a draft' : 'drafts'} to check`
				: ', all checked'
		}.`
	);
	function clear() {
		query = '';
		view = 'live';
	}
</script>

<ContentHeader {status}>
	{#snippet primary()}
		<Button href="/my/help" variant="secondary" icon="external">See what operators see</Button>
		<Button href="/admin/panic/new" icon="plus">New card</Button>
	{/snippet}
</ContentHeader>

{#if message}<Notice>{message}</Notice>{/if}

<Toolbar label="Filter the help cards">
	{#snippet start()}
		<ChipRow label="Which cards">
			<Chip
				label="In use"
				count={counts.live}
				selected={view === 'live'}
				onclick={() => (view = 'live')}
			/>
			{#if counts.drafts || view === 'drafts'}
				<Chip
					label="To check"
					count={counts.drafts}
					selected={view === 'drafts'}
					onclick={() => (view = 'drafts')}
				/>
			{/if}
			<Chip
				label="Archived"
				count={counts.archived}
				selected={view === 'archived'}
				onclick={() => (view = 'archived')}
			/>
		</ChipRow>
	{/snippet}
	{#snippet search()}
		<Field
			label="Search help cards"
			hideLabel
			id="pc-search"
			type="search"
			icon="search"
			placeholder="Search by what is wrong or job"
			autocomplete="off"
			bind:value={query}
		/>
	{/snippet}
</Toolbar>

{#if shown.length === 0}
	<Card>
		{#if q || view === 'drafts'}
			<EmptyState kind="filtered" title="No card matches" onclear={clear}>
				Try fewer words, or look in another view.
			</EmptyState>
		{:else if view === 'archived'}
			<EmptyState icon="bulb" title="Nothing is archived">
				Archived cards wait here until you bring them back.
			</EmptyState>
		{:else}
			<EmptyState icon="bulb" title="No help cards yet">
				Start one with New card. Operators see it as soon as you save it.
			</EmptyState>
		{/if}
	</Card>
{:else}
	{#if shown.some((c) => c.draft)}<StatusKey items={DRAFT_KEY} />{/if}
	<ul data-tour="panic-list">
		{#each shown as c (c.slug)}
			<li
				animate:listFlip
				in:fade={{ duration: prefersReducedMotion() ? 0 : 160 }}
				use:contextMenu={() => ({
					label: c.title,
					groups: [
						c.archived
							? [
									{
										label: 'Bring back',
										icon: 'history',
										onselect: () => menuAction('?/unarchive', { slug: c.slug })
									}
								]
							: [
									{
										label: c.draft ? 'Check and edit' : 'Edit',
										icon: 'edit',
										href: `/admin/panic/${c.slug}`
									},
									{
										label: 'Archive',
										icon: 'archive',
										onselect: () => menuAction('?/archive', { slug: c.slug })
									}
								]
					]
				})}
			>
				<Card as="article" label={c.title} job={c.job || undefined}>
					<h2>{c.title}</h2>
					<p class="meta">
						<Badge tone={c.job || 'neutral'} dot>{jobWords(c.job)}</Badge>
						<span>{c.steps} {c.steps === 1 ? 'step' : 'steps'}</span>
						{#if c.draft}
							<StatusChip state="state-draft-to-check" short />
						{:else if c.updatedBy}
							<span>Checked by {c.updatedBy}</span>
						{/if}
					</p>
					<div class="acts">
						{#if c.archived}
							<form method="post" action="?/unarchive" use:enhance>
								<input type="hidden" name="slug" value={c.slug} />
								<Button type="submit" size="sm" variant="secondary">
									Bring back<span class="visually-hidden">: {c.title}</span>
								</Button>
							</form>
						{:else}
							<Button href="/admin/panic/{c.slug}" size="sm" variant="secondary" icon="edit">
								{c.draft ? 'Check and edit' : 'Edit'}<span class="visually-hidden">
									: {c.title}
								</span>
							</Button>
							<form method="post" action="?/archive" use:enhance>
								<input type="hidden" name="slug" value={c.slug} />
								<Button type="submit" size="sm" variant="quiet">
									Archive<span class="visually-hidden">: {c.title}</span>
								</Button>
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
		justify-content: space-between;
	}
</style>
