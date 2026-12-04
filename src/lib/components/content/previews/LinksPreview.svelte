<script lang="ts">
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	// A list of training links as readers see it, from the items being edited (or the live or
	// built-in copy): the guide cards on Learn, the creative lessons on Learn, the "Brush up"
	// card beside a checklist, and the Churchfront picks. Each is the reader's own component.
	import type { GuidesBlock } from '#lib/blocks/types.js';
	import GuidesCreative from '#lib/components/blocks/parts/GuidesCreative.svelte';
	import ChurchfrontGuide from '#lib/components/courses/ChurchfrontGuide.svelte';
	import GuideCard from '#lib/components/public/GuideCard.svelte';
	import { Card, ListRow } from '#lib/components/ui/index.js';
	import {
		brushUpOf,
		churchfrontOf,
		creativeOf,
		guidesOf,
		type LinkItem,
		type LinkListKey
	} from '#lib/training-links.js';

	let { listKey, items }: { listKey: LinkListKey; items: LinkItem[] } = $props();

	// A half-typed row (no title, no web address yet) is left out, as the server would refuse it.
	const ready = (i: LinkItem) =>
		!i.archived && String(i.title ?? '').trim() && /^https?:\/\//.test(String(i.href ?? '').trim());
	const rows = $derived(items.filter(ready));
	const SHOWN = 3;

	const guides = $derived(guidesOf(rows));
	const creative = $derived(creativeOf(rows));
	const brush = $derived(brushUpOf(rows));
	const picks = $derived(churchfrontOf(rows));
	const stub: GuidesBlock = {
		id: 'preview',
		type: 'guides',
		variant: 'creative',
		title: 'Free photo and video lessons',
		lede: '',
		figure: '',
		link: null
	};
</script>

<div class="lp">
	{#if !rows.length}
		<EmptyState
			variant="line"
			title="Nothing to show yet. Add a link with a title and a web address."
		/>
	{:else if listKey === 'guides'}
		<div class="guides">
			{#each guides.slice(0, SHOWN) as g (g.href)}
				<GuideCard guide={g} />
			{/each}
		</div>
		{#if guides.length > SHOWN}<p class="more">and {guides.length - SHOWN} more</p>{/if}
	{:else if listKey === 'creative'}
		<GuidesCreative block={stub} groups={creative} />
	{:else if listKey === 'brush-up'}
		<Card title="Brush up before Sunday" figure="free" pad="flush">
			<ul class="ui-list">
				{#each Object.entries(brush) as [role, links] (role)}
					{#each links as link (link.href)}
						<ListRow
							title={link.title}
							meta="{role}: {link.minutes} min, {link.kind === 'video'
								? 'free video'
								: 'free Churchfront account'}"
							href={link.href}
						/>
					{/each}
				{/each}
			</ul>
		</Card>
	{:else}
		<div class="picks"><ChurchfrontGuide {picks} picksOnly /></div>
	{/if}
</div>

<style>
	.lp {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	.guides {
		display: grid;
		gap: var(--s-4);
		grid-template-columns: minmax(0, 1fr);
	}
	.more {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* The picks rail alone: no second column beside it. */
	.picks :global(.col-rail) {
		display: block;
	}
</style>
