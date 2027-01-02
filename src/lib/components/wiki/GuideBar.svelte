<script lang="ts">
	// The guide bar and its one sheet (wave 2.8), shown under 1280px while reading a guide. ONE
	// sticky bar, 52px: left, a back link to the parent with the section's icon; right, the
	// reading word, "Contents" and Search. Its bottom hairline is the reading progress.
	// "Contents" opens the one sheet: chips "On this page" and "All guides", and the guide's
	// tools (Share, Print, My checklist, Edit) in its foot. Search reopens the last search, so a
	// guide reached from a result is one tap from the others. DESIGN.md "The guide on a phone".
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import { Button, Chip, ChipRow, IconButton, Sheet } from '#lib/components/ui/index.js';
	import SectionIcon from '#lib/components/wiki/SectionIcon.svelte';
	import { isRead, readWord, type Reading } from '#lib/reading.js';
	import { isJobSection, sectionOf } from '#lib/wiki/sections.js';
	import GuideTree from '#lib/components/wiki/GuideTree.svelte';
	import OnThisPage from '#lib/components/wiki/OnThisPage.svelte';
	import { backToSearch } from '#lib/components/wiki/search-state.svelte.js';
	import { wikiUi } from '#lib/components/wiki/wiki-ui.svelte.js';
	import type { DocHeading } from '#lib/editor/types.js';
	import type { ComponentProps } from 'svelte';

	let {
		tree,
		headings,
		currentId,
		height = $bindable(0)
	}: {
		tree: ComponentProps<typeof GuideTree>['tree'];
		/** The current guide's headings (already cut to the contents). */
		headings: DocHeading[];
		currentId: string | null;
		/** The bar's height (0 where it is hidden), for the sticky things under it. */
		height?: number;
	} = $props();

	const reading = $derived(!!currentId);
	const rail = $derived(headings.length > 1);

	// What the guide bar and the sheet's foot need from the guide's own data.
	type GuideData = {
		page?: { id: string; slug: string; area: string; title: string };
		crumbs?: { id: string; slug: string; title: string }[];
		canEdit?: boolean;
		track?: boolean;
		reading?: Reading | null;
	};
	const guide = $derived(page.data as GuideData);
	// The one way back: the learning path they came from, the guide above, else every guide.
	const back = $derived.by(() => {
		const c = guide.crumbs?.at(-1);
		return (
			wikiUi.back ??
			(c ? { href: `/wiki/${c.slug}`, label: c.title } : { href: '/wiki', label: 'Guides' })
		);
	});
	const look = $derived(guide.page ? sectionOf(guide.page) : null);
	const checklist = $derived(!!guide.page && isJobSection(guide.page.slug));
	// The reading word: what this visit has reached (wikiUi.read, from ReadingTrack), and before
	// that runs (the server's render) what is stored, so the bar never flashes "Not started".
	const read = $derived(
		!guide.track
			? null
			: (wikiUi.read ?? {
					percent: isRead(guide.reading) ? 100 : (guide.reading?.percent ?? 0),
					word: readWord(guide.reading),
					done: isRead(guide.reading)
				})
	);

	// The one Contents sheet and which of its two views shows.
	let contentsOpen = $state(false);
	let view = $state<'page' | 'all'>('page');
	function openContents(v: 'page' | 'all' = rail ? 'page' : 'all') {
		view = v;
		contentsOpen = true;
	}
	// Any page may still ask for the guide list (wikiUi.treeOpen): it is this sheet's second view.
	$effect(() => {
		if (wikiUi.treeOpen) {
			wikiUi.treeOpen = false;
			openContents('all');
		}
	});
	/** A tool in the sheet's foot: the sheet goes first, so only one overlay is ever up. */
	function share() {
		contentsOpen = false;
		wikiUi.shareOpen = true;
	}
	/** The words open where they stand (the guide page), at the place being read. */
	function editHere() {
		contentsOpen = false;
		wikiUi.editAsked = true;
	}
	function print() {
		contentsOpen = false;
		// After the sheet has gone, or it prints over the guide.
		setTimeout(() => window.print(), 250);
	}

	afterNavigate(() => {
		wikiUi.treeOpen = false;
		contentsOpen = false;
	});
</script>

{#if reading}
	<div class="gbar" role="navigation" aria-label="Guide tools" bind:offsetHeight={height}>
		<a class="back" href={back.href}>
			<span class="flip"><Icon name="chevron" size={18} /></span>
			{#if look}<SectionIcon {look} size="sm" />{/if}
			<span class="back-w">{back.label}</span>
		</a>
		<span class="gb-end">
			{#if read}
				<span class="read" class:done={read.done} data-tour="reading-progress">
					{#if read.done}<Icon name="check" size={14} />{/if}{read.word}
				</span>
			{/if}
			<button
				type="button"
				class="cbtn"
				aria-label="Contents"
				aria-haspopup="dialog"
				onclick={() => openContents()}
			>
				<Icon name="list" size={20} /><span class="cw" aria-hidden="true">Contents</span>
			</button>
			<IconButton icon="search" label="Search" onclick={() => backToSearch()} />
		</span>
		{#if read}
			<span
				class="prog"
				role="progressbar"
				aria-label="How much of this you have read"
				aria-valuemin={0}
				aria-valuemax={100}
				aria-valuenow={read.percent}
				aria-valuetext={read.word}
			>
				<span class="fill" style:width="{read.percent}%"></span>
			</span>
		{/if}
	</div>
{/if}

<Sheet bind:open={contentsOpen} title={reading ? 'This guide' : 'All guides'} size="tall">
	{#snippet chips()}
		{#if reading && rail}
			<ChipRow label="What to list">
				<Chip label="On this page" selected={view === 'page'} onclick={() => (view = 'page')} />
				<Chip label="All guides" selected={view === 'all'} onclick={() => (view = 'all')} />
			</ChipRow>
		{/if}
	{/snippet}
	{#if reading && rail && view === 'page'}
		<OnThisPage {headings} onpick={() => (contentsOpen = false)} />
	{:else}
		<GuideTree {tree} {currentId} />
	{/if}
	{#snippet footer()}
		{#if reading && guide.page}
			<div class="tools">
				<Button variant="quiet" size="sm" icon="link" onclick={share}>Share</Button>
				<Button variant="quiet" size="sm" icon="print" onclick={print}>Print</Button>
				{#if checklist}
					<Button variant="quiet" size="sm" icon="list" href="/my/checklist">My checklist</Button>
				{/if}
				{#if guide.canEdit}
					<Button variant="quiet" size="sm" icon="edit" onclick={editHere}>Edit</Button>
				{/if}
			</div>
		{/if}
	{/snippet}
</Sheet>

<style>
	/* Phones and tablets: one slim bar that stays at the top while you read. */
	.gbar {
		position: sticky;
		top: var(--rail-top, 0px);
		z-index: var(--z-sticky);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		min-height: 52px; /* raw-ok: the guide bar, one row (44px targets plus the progress line) */
		padding: 0 var(--gutter);
		background: color-mix(in srgb, var(--bg) 94%, transparent);
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
	}
	.back {
		flex: 0 1 auto;
		min-width: 0;
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		min-height: var(--tap);
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		text-decoration: none;
		border-radius: var(--r-sm);
	}
	.back .flip {
		display: inline-flex;
		transform: scaleX(-1);
		color: var(--ink2);
	}
	.back-w {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.gb-end {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
	}
	.read {
		display: inline-flex;
		align-items: center;
		gap: var(--s-h);
		padding-right: var(--s-1);
		font-size: var(--t-xs);
		color: var(--ink2);
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	.read.done {
		color: var(--ink);
	}
	.cbtn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-1h);
		min-width: var(--tap);
		min-height: var(--tap);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--acc);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		white-space: nowrap;
		cursor: pointer;
	}
	@media (hover: hover) {
		.cbtn:hover,
		.back:hover {
			background: var(--sf2);
		}
	}
	/* 320px: the word goes, the button keeps its name for a screen reader. */
	@media (max-width: 359.98px) /* raw-ok: the narrowest phones */ {
		.cw {
			display: none;
		}
	}
	/* The bar's bottom hairline is the reading progress: width only. */
	.prog {
		position: absolute;
		inset: auto 0 0 0;
		height: 3px;
		background: var(--ln);
	}
	.gbar:not(:has(.prog)) {
		border-bottom: 1px solid var(--ln);
	}
	.fill {
		display: block;
		height: 100%;
		background: var(--sky);
		transition: width var(--dur-3) var(--ease-out);
	}
	@media (prefers-reduced-motion: reduce) {
		.fill {
			transition: none;
		}
	}
	.tools {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--s-1) var(--s-2);
		width: 100%;
	}
	.back:focus-visible,
	.cbtn:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	@media (min-width: 1280px) {
		.gbar {
			display: none;
		}
	}
	@media print {
		.gbar {
			display: none;
		}
	}
</style>
