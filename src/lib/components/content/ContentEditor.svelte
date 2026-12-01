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
		children: Snippet;
	} = $props();
</script>

<svelte:head>
	<title>{title} · Coordinators · Crestview Media Team</title>
</svelte:head>

{#snippet acts()}
	{#if primary}{@render primary()}{/if}
	{#if menu.length}<Menu items={menu} label="More" />{/if}
{/snippet}

{#if focus}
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
	<TourSlot part="card" />
	{#if !bar}<p class="visually-hidden" aria-live="polite">{status ?? ''}</p>{/if}
	<div class="page-wrap body">{@render children()}</div>
{:else}
	{#if bar}
		<PageHeader {title} {back} />
		<EditorBar {...bar} />
	{:else}
		<PageHeader {title} {back} {status} actions={acts} />
		<p class="visually-hidden" aria-live="polite">{status ?? ''}</p>
	{/if}
	{@render children()}
{/if}

<style>
	.bar {
		position: sticky;
		top: var(--rail-top, 0px);
		z-index: 7;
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
		font-weight: 700;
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
		flex: 1 1 14rem;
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
		font-weight: 700;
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
