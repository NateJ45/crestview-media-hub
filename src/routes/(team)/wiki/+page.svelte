<script lang="ts">
	import { can } from '#lib/capabilities.js';
	// Guides home: search first, then what to do when something is wrong, then the sections
	// and what changed lately.
	import Icon from '#lib/components/Icon.svelte';
	import SectionIcon from '#lib/components/wiki/SectionIcon.svelte';
	import { openSearch } from '#lib/components/wiki/search-state.svelte.js';
	import { sectionOf } from '#lib/wiki/sections.js';
	import { Button, Card, EmptyState, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import { descendantCount, flattenTree, recentlyUpdated, relativeDate } from '#lib/wiki/reader.js';
	import { AREAS } from '#lib/wiki/types.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const all = $derived(flattenTree(data.tree));
	// The section's own front page is not a fix, so it stays out of the list.
	const fixes = $derived(
		all.filter((p) => p.area === 'troubleshooting' && !all.some((q) => q.parentId === p.id))
	);
	const recent = $derived(recentlyUpdated(all, 5));
	const canEdit = $derived(can(data.myRoles, 'guides.edit'));
	const toneOf = (area: string) => {
		const t = AREAS.find((a) => a.id === area)?.tone;
		return t ?? undefined;
	};
	const guideWord = (n: number) => `${n} ${n === 1 ? 'guide' : 'guides'}`;
</script>

<svelte:head><title>Guides · Crestview Media Team</title></svelte:head>

<PageHeader
	title="Guides"
	lede="Step-by-step help for Sunday mornings, written by the people who run them."
/>

{#if data.tree.length === 0}
	<Card pad="lg" label="No guides">
		<EmptyState title="No guides yet" icon="book">
			When the coordinators write the first guide, it shows here.
			{#snippet action()}
				{#if canEdit}
					<Button href="/admin/wiki/new">Write the first guide</Button>
				{:else}
					<Button variant="secondary" href="/my">Back to My Sundays</Button>
				{/if}
			{/snippet}
		</EmptyState>
	</Card>
{:else}
	<button type="button" class="find" onclick={() => openSearch()}>
		<Icon name="search" size={24} />
		<span class="find-words">Search the guides</span>
		<span class="find-key" aria-hidden="true">Ctrl K</span>
	</button>

	{#if fixes.length}
		<Card title="Something's wrong?" tone="warn" pad="flush">
			<ul class="ui-list fixes">
				{#each fixes as p (p.id)}
					<ListRow title={p.title} meta={p.summary || undefined} href="/wiki/{p.slug}" />
				{/each}
			</ul>
		</Card>
	{/if}

	<section class="sections" aria-labelledby="sections-h">
		<h2 id="sections-h" class="h2">Browse by section</h2>
		<ul class="grid">
			{#each data.tree as n (n.id)}
				{@const count = descendantCount(n)}
				<li>
					<Card href="/wiki/{n.slug}" job={toneOf(n.area)} pad="md">
						<span class="c-head">
							<SectionIcon look={sectionOf(n)} /><span class="c-title">{n.title}</span>
						</span>
						{#if n.summary}<span class="c-sum">{n.summary}</span>{/if}
						<span class="c-foot">
							<span class="c-count">{count ? guideWord(count + 1) : 'One guide'}</span>
						</span>
					</Card>
				</li>
			{/each}
		</ul>
	</section>

	{#if recent.length}
		<Card title="Recently updated" pad="flush">
			<ul class="ui-list">
				{#each recent as p (p.id)}
					<ListRow
						title={p.title}
						meta={`${relativeDate(p.updatedAt)}${p.updatedBy && p.updatedBy !== 'Import' ? `, by ${p.updatedBy}` : ''}`}
						href="/wiki/{p.slug}"
					/>
				{/each}
			</ul>
		</Card>
	{/if}
{/if}

<style>
	.find {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		max-width: 44rem;
		min-height: 56px;
		padding: 0 var(--s-5);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow:
			inset 0 0 0 2px var(--ln2),
			var(--e-1);
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-md);
		text-align: left;
		cursor: pointer;
		transition:
			box-shadow var(--dur-2) var(--press),
			transform var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.find:hover {
			box-shadow:
				inset 0 0 0 2px var(--acc),
				var(--e-1);
		}
	}
	.find:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 3px;
	}
	.find-words {
		flex: 1;
		font-weight: 600;
		color: var(--ink);
	}
	.find-key {
		display: none;
		padding: 2px 10px;
		border-radius: 8px;
		background: var(--sf2);
		box-shadow: inset 0 0 0 1px var(--ln);
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--ink2);
	}
	@media (min-width: 1024px) {
		.find-key {
			display: inline;
		}
	}
	.sections {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.h2 {
		font-size: var(--t-lg);
		font-weight: 700;
	}
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
		gap: var(--s-4);
	}
	.c-head {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	/* Many fixes: two columns once there is room, so the sections stay near the top. */
	@media (min-width: 1440px) {
		.fixes {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	.c-title {
		font-family: var(--serif);
		font-size: var(--t-lg);
		font-weight: 600;
		line-height: 1.2;
		color: var(--ink);
	}
	.c-sum {
		color: var(--ink2);
		line-height: 1.45;
	}
	.c-foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		margin-top: auto;
	}
	.c-count {
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--ink2);
	}
</style>
