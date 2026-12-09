<script lang="ts">
	// The editor template for checklists, team news, emails, pictures, guide history and the
	// public page editor's chrome: ONE top row (back link, title, save state in grey words, the
	// primary action at right), then the form below (FormLayout at the wide measure, or a
	// custom body). Secondary actions (Archive, History, Preview, Publish later) go in the
	// worded "More" Menu. With `focus` (a screen that drops the app frame) the row is a slim
	// sticky bar instead of a page header. DESIGN.md "Content lists and editors".
	import type { ComponentProps, Snippet } from 'svelte';
	import { Menu, PageHeader } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import TourSlot from '#lib/components/tours/TourSlot.svelte';
	import EditorBar from './EditorBar.svelte';

	type BarProps = ComponentProps<typeof EditorBar>;

	type Item = { label: string; href?: string; onselect?: () => void; danger?: boolean };

	let {
		title,
		back,
		status,
		primary,
		menu = [],
		focus = false,
		bar,
		measure,
		children
	}: {
		title: string;
		back: { href: string; label: string };
		/** Save state or what the item is, in words: "Saved 2 minutes ago", "Draft". */
		status?: string;
		/** The one primary action (Save or Publish, by capability). */
		primary?: Snippet;
		menu?: Item[];
		/** A focused screen with no app frame: a sticky bar, and a padded body. */
		focus?: boolean;
		/** The one action bar (EditorBar props). When given, the header carries only the title and
		 *  the back link and the bar sits right under it; `status`, `primary` and `menu` are unused. */
		bar?: BarProps;
		/** The form's centred measure ("960px" for a wide FormLayout) when nothing sits beside it, so
		 *  the header lines up with it (app.css "head-col"). Leave out for a frame with a preview. */
		measure?: string;
		children: Snippet;
	} = $props();

	// The sticky top's height, so a sticky side panel below it (EditorFrame) clears it.
	let topH = $state(0);
</script>

<svelte:head>
	<title>{title} · Hub settings · Crestview Media &amp; Worship</title>
</svelte:head>

{#snippet acts()}
	{#if primary}{@render primary()}{/if}
	{#if menu.length}<Menu items={menu} label="More" />{/if}
{/snippet}

{#if focus}
	<!-- One sticky unit: the header and the action bar stay together at the top, so the bar
	     never covers the back link. -->
	<div class="top" bind:clientHeight={topH}>
		<header class="bar">
			<a class="back" href={back.href}>
				<span class="flip" aria-hidden="true"><Icon name="arrow-right" size={22} /></span>
				<span>{back.label}</span>
			</a>
			<div class="id">
				<h1>{title}</h1>
				{#if status && !bar}<p class="state">{status}</p>{/if}
			</div>
			<div class="acts" data-tour="editor-actions">
				<TourSlot part="help" />{#if !bar}{@render acts()}{/if}
			</div>
		</header>
		{#if bar}<EditorBar {...bar} />{/if}
	</div>
	<TourSlot part="card" />
	{#if !bar}<p class="visually-hidden" aria-live="polite">{status ?? ''}</p>{/if}
	<div class="page-wrap body" style:--editor-top="{topH}px">{@render children()}</div>
{:else}
	{#if bar}
		<div class={measure ? 'head-col' : 'head-plain'} style:--head-m={measure}>
			<PageHeader {title} {back} />
		</div>
		<!-- Adds no box (the bar stays sticky); passes the measure so its contents line up. -->
		<div class="head-plain" style:--bar-m={measure} style:--bar-pad={measure ? '0px' : undefined}>
			<EditorBar {...bar} floating />
		</div>
	{:else}
		<div class={measure ? 'head-col' : 'head-plain'} style:--head-m={measure}>
			<PageHeader {title} {back} {status} actions={acts} />
		</div>
		<p class="visually-hidden" aria-live="polite">{status ?? ''}</p>
	{/if}
	{@render children()}
{/if}

<style>
	/* No measure: the wrapper adds no box, so the header is laid out as before. */
	.head-plain {
		display: contents;
	}
	/* Phones: the title row scrolls away and only the action bar (its own sticky) stays. */
	.top {
		display: contents;
	}
	@media (min-width: 720px) {
		.top {
			display: block;
			position: sticky;
			top: var(--rail-top, 0px);
			z-index: var(--z-sticky);
		}
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		padding: var(--s-2) var(--gutter);
		background: var(--sf);
		border-bottom: 1px solid var(--ln);
	}
	.back {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border-radius: var(--r-sm);
		color: var(--acc);
		font-weight: var(--w-bold);
		text-decoration: none;
		white-space: nowrap;
		transition: background var(--dur-1) var(--ease-out);
	}
	.back:hover {
		background: var(--accbg);
	}
	.back:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.flip {
		display: inline-flex;
		transform: scaleX(-1);
	}
	.id {
		flex: 1 1 6rem;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: var(--s-3);
		padding-left: var(--s-3);
		border-left: 1px solid var(--ln);
	}
	h1 {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-bold);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.state {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin-left: auto;
	}
	.body {
		padding-top: var(--gutter);
	}
	@media (prefers-reduced-motion: reduce) {
		.back {
			transition: none;
		}
	}
</style>
