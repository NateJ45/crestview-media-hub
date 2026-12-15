<script lang="ts">
	// "Browse by section" (2026-12-05 polish, after help-centre homes: a short shelf per
	// section, every guide a full-width row that reads at a glance). From 640px each section is
	// one card of equal height in a two-column grid: the section's icon, name and count as its
	// head, then up to five guides as rows (a tick where the reader has finished it), then "All
	// in <section>" when there are more. Under 640px the sections are plain phone rows (icon
	// tile, name, "12 guides") with no picks under them: a section is one tap away.
	import Icon from '../Icon.svelte';
	import SectionIcon from './SectionIcon.svelte';
	import { Card, ListRow } from '#lib/components/ui/index.js';
	import { sectionOf } from '#lib/wiki/sections.js';
	import { descendantCount } from '#lib/wiki/reader.js';
	import type { WikiTreeNode } from '#lib/wiki/types.js';
	import { contextMenu, linkMenu } from '../ui/context-menu.svelte.js';

	/** A guide row's menu: open, new tab, copy link, then the rest of its section. */
	const guideMenu = (title: string, slug: string, section: string, sectionSlug: string) =>
		linkMenu(title, `/wiki/${slug}`, [
			{ label: `All of ${section}`, icon: 'list', href: `/wiki/${sectionSlug}` }
		]);

	let {
		tree,
		academy = false,
		read = [],
		docs = false
	}: { tree: WikiTreeNode[]; academy?: boolean; read?: string[]; docs?: boolean } = $props();
	const done = $derived(new Set(read));
	const guideWord = (n: number) => `${n} ${n === 1 ? 'guide' : 'guides'}`;
	const PICKS = 5;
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
				{#if docs}
					<ListRow title="Documents" meta="Manuals, wiring and paperwork" href="/wiki/library">
						{#snippet leading()}
							<SectionIcon look={{ id: 'docs', icon: 'list', tone: 'neutral' }} />
						{/snippet}
					</ListRow>
				{/if}
			</ul>
		</Card>
	</div>
	<ul class="cards" data-vt-cards>
		{#each tree as n (n.id)}
			{@const count = descendantCount(n)}
			{@const picks = n.children.slice(0, PICKS)}
			{@const readHere = n.children.filter((c) => done.has(c.id)).length}
			<li class="card">
				<a class="s-head" href="/wiki/{n.slug}">
					<SectionIcon look={sectionOf(n)} />
					<span class="s-tx">
						<span class="s-t">{n.title}</span>
						<span class="s-m">
							{count ? guideWord(count + 1) : 'One guide'}{readHere ? `, ${readHere} read` : ''}
						</span>
					</span>
					<span class="s-go" aria-hidden="true"><Icon name="arrow-right" size={18} /></span>
				</a>
				{#if n.summary}<p class="s-sum">{n.summary}</p>{/if}
				{#if picks.length}
					<ul class="s-list">
						{#each picks as c (c.id)}
							<li>
								<a
									href="/wiki/{c.slug}"
									class:read={done.has(c.id)}
									use:contextMenu={() => guideMenu(c.title, c.slug, n.title, n.slug)}
								>
									<span class="s-dot" aria-hidden="true">
										{#if done.has(c.id)}<Icon name="check" size={14} />{/if}
									</span>
									<span class="s-name">{c.title}</span>
									{#if done.has(c.id)}<span class="visually-hidden">, read</span>{/if}
								</a>
							</li>
						{/each}
					</ul>
				{/if}
				{#if n.children.length > picks.length}
					<a class="more" href="/wiki/{n.slug}">
						All {n.children.length} in {n.title}<Icon name="chevron" size={16} />
					</a>
				{/if}
			</li>
		{/each}
		{#if academy}
			<li class="card video">
				<a class="s-head" href="/my/learn/library?kind=churchfront">
					<SectionIcon look={{ id: 'video', icon: 'live', tone: 'info' }} />
					<span class="s-tx">
						<span class="s-t">Churchfront video library</span>
						<span class="s-m">Free video training</span>
					</span>
					<span class="s-go" aria-hidden="true"><Icon name="arrow-right" size={18} /></span>
				</a>
				<p class="s-sum">Short lessons on church sound, cameras and the live stream.</p>
			</li>
		{/if}
	</ul>
</section>

<style>
	.secs {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
	}
	.secs-h {
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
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
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
		gap: var(--gutter);
	}
	.card {
		display: flex;
		flex-direction: column;
		min-width: 0;
		padding: var(--s-2) var(--s-2) var(--s-3);
		border-radius: var(--r-lg);
		background: var(--card-sheen);
		box-shadow: var(--elev-flat);
	}
	.s-head {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		padding: var(--s-2);
		border-radius: var(--r-sm);
		color: var(--ink);
		text-decoration: none;
		transition: background-color var(--dur-1) var(--press);
	}
	.s-head:focus-visible,
	.s-list a:focus-visible,
	.more:focus-visible {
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
	.s-go {
		display: inline-flex;
		color: var(--ink3);
		transition:
			transform var(--dur-1) var(--press),
			color var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.s-head:hover {
			background: var(--sf2);
		}
		.s-head:hover .s-go {
			color: var(--acc);
			transform: translateX(2px);
		}
	}
	.s-sum {
		margin: 0;
		padding: 0 var(--s-2) var(--s-2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.s-list {
		list-style: none;
		margin: 0;
		padding: var(--s-1) 0 0;
		border-top: 1px solid var(--ln);
		display: flex;
		flex-direction: column;
	}
	.s-list a {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-2);
		border-radius: var(--r-sm);
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-decoration: none;
		transition: background-color var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.s-list a:hover {
			background: var(--sf2);
			color: var(--acc);
		}
	}
	.s-list a.read {
		color: var(--ink2);
		font-weight: var(--w-regular);
	}
	.s-dot {
		flex-shrink: 0;
		display: inline-grid;
		place-items: center;
		width: 18px; /* raw-ok: tick well beside a row */
		height: 18px; /* raw-ok: tick well beside a row */
		border-radius: var(--r-pill);
		box-shadow: var(--ring-firm);
		color: var(--acc);
	}
	.read .s-dot {
		box-shadow: none;
		background: var(--skybg);
	}
	.s-name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.more {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		align-self: flex-start;
		min-height: var(--tap);
		margin-top: auto;
		padding: 0 var(--s-2);
		color: var(--acc);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-decoration: none;
	}
	@media (hover: hover) {
		.more:hover {
			text-decoration: underline;
			text-underline-offset: 3px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.s-head,
		.s-go,
		.s-list a {
			transition: none;
		}
	}
</style>
