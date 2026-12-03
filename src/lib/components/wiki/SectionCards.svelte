<script lang="ts">
	// "Browse by section": one card per guide section with its first few guides, and (for the
	// Academy) the Churchfront video library card. Under 640px the sections are plain phone
	// rows (icon tile, name, "12 guides") with no picks under them: the list fits one screen
	// and a section is one tap away (wave 2.8).
	import SectionIcon from './SectionIcon.svelte';
	import { Card, ListRow } from '#lib/components/ui/index.js';
	import { sectionOf } from '#lib/wiki/sections.js';
	import { descendantCount } from '#lib/wiki/reader.js';
	import type { WikiTreeNode } from '#lib/wiki/types.js';

	let { tree, academy = false }: { tree: WikiTreeNode[]; academy?: boolean } = $props();
	const guideWord = (n: number) => `${n} ${n === 1 ? 'guide' : 'guides'}`;
</script>

<section class="secs" data-tour="guide-sections" aria-labelledby="secs-h">
	<h2 id="secs-h" class="secs-h">Browse by section</h2>
	<div class="rows">
		<Card pad="flush" label="Sections">
			<ul class="ui-list">
				{#each tree as n (n.id)}
					{@const count = descendantCount(n)}
					<ListRow
						title={n.title}
						meta={count ? guideWord(count + 1) : 'One guide'}
						href="/wiki/{n.slug}"
					>
						{#snippet leading()}<SectionIcon look={sectionOf(n)} />{/snippet}
					</ListRow>
				{/each}
				{#if academy}
					<ListRow
						title="Churchfront video library"
						meta="Free video training"
						href="/my/learn/library?kind=churchfront"
					>
						{#snippet leading()}
							<SectionIcon look={{ id: 'video', icon: 'live', tone: 'info' }} />
						{/snippet}
					</ListRow>
				{/if}
			</ul>
		</Card>
	</div>
	<ul class="cards" data-vt-cards>
		{#each tree as n (n.id)}
			{@const count = descendantCount(n)}
			{@const picks = n.children.slice(0, 4)}
			<li>
				<Card pad="md" label={n.title}>
					<a class="s-head" href="/wiki/{n.slug}">
						<SectionIcon look={sectionOf(n)} />
						<span class="s-tx">
							<span class="s-t">{n.title}</span>
							<span class="s-m">{count ? guideWord(count + 1) : 'One guide'}</span>
						</span>
					</a>
					{#if picks.length}
						<ul class="s-list">
							{#each picks as c (c.id)}
								<li><a href="/wiki/{c.slug}">{c.title}</a></li>
							{/each}
							{#if n.children.length > picks.length}
								<li class="more"><a href="/wiki/{n.slug}">All in {n.title}</a></li>
							{/if}
						</ul>
					{/if}
				</Card>
			</li>
		{/each}
		{#if academy}
			<li>
				<Card pad="md" label="Churchfront video library">
					<a class="s-head" href="/my/learn/library?kind=churchfront">
						<SectionIcon look={{ id: 'video', icon: 'live', tone: 'info' }} />
						<span class="s-tx">
							<span class="s-t">Churchfront video library</span>
							<span class="s-m">Free video training for church sound, camera and stream teams</span>
						</span>
					</a>
				</Card>
			</li>
		{/if}
	</ul>
</section>

<style>
	.secs {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.secs-h {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
	}
	.cards {
		display: none;
	}
	@media (min-width: 640px) {
		.rows {
			display: none;
		}
		.cards {
			display: grid;
		}
	}
	.cards {
		list-style: none;
		margin: 0;
		padding: 0;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
		gap: var(--gutter);
		align-items: start;
	}
	.cards > li {
		display: contents;
	}
	.s-head {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		color: var(--ink);
		text-decoration: none;
	}
	.s-head:focus-visible,
	.s-list a:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	.s-tx {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
	}
	.s-t {
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
	}
	.s-m {
		font-size: var(--t-sm);
		color: var(--ink2);
		line-height: var(--lh-body);
	}
	@media (hover: hover) {
		.s-head:hover .s-t {
			color: var(--acc);
			text-decoration: underline;
			text-underline-offset: 3px;
		}
	}
	.s-list {
		list-style: none;
		margin: var(--s-3) 0 0;
		padding: var(--s-2) 0 0;
		border-top: 1px solid var(--ln);
		display: flex;
		flex-direction: column;
	}
	.s-list a {
		display: flex;
		align-items: center;
		min-height: var(--tap);
		color: var(--acc);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.s-list .more a {
		color: var(--ink2);
	}
</style>
