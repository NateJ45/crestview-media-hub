<script lang="ts">
	// The one layout of the map screens (viewer and editor; docs/DESIGN.md "Booth map"): the
	// picture fills the panel and an inspector sits beside it.
	//
	// From 1024px the shell is as tall as the window allows (`fitFrame`), the picture takes the
	// width and the inspector is a 20rem column on the right that scrolls by itself. It shows the
	// picked part (`detail`) or, with nothing picked, the map's own sections (`home`), and closes
	// with X to give the picture the whole panel ("Details" on the picture brings it back).
	// Picking a part opens it again.
	//
	// Below 1024px the picture is a fixed share of the window, the `home` sections follow it in
	// the page, and the picked part is a bottom `Sheet` (`narrow="sheet"`, the viewer) or the
	// first block under the picture (`narrow="inline"`, the editor: a sheet over the picture would
	// stop a box being dragged).
	import { onMount, type Snippet } from 'svelte';
	import { fitFrame } from '#lib/fit-frame.js';
	import { Button, IconButton, Sheet } from '#lib/components/ui/index.js';

	let {
		open = $bindable(true),
		picked = false,
		label,
		homeTitle,
		detailTitle = '',
		detailSubtitle = '',
		narrow = 'sheet',
		reserve = '0px',
		onclear,
		tools,
		stage,
		home,
		detail
	}: {
		/** The inspector column is showing (from 1024px). */
		open?: boolean;
		/** A part is picked: the inspector shows `detail`. */
		picked?: boolean;
		/** The inspector's accessible name ("Map details"). */
		label: string;
		/** The heading over `home`. */
		homeTitle: string;
		detailTitle?: string;
		detailSubtitle?: string;
		narrow?: 'sheet' | 'inline';
		/** Height to leave under the shell from 1024px (a sticky `ActionBar` after it). */
		reserve?: string;
		/** Let go of the picked part (the inspector's back button, the sheet closing). */
		onclear?: () => void;
		/** A row over the picture: view switches, Undo, a status line. */
		tools?: Snippet;
		/** The picture: `MapCanvas` with `fill` set to the argument (true from 1024px, where the
		 *  shell has a height of its own; below it the picture is as tall as it needs). */
		stage: Snippet<[boolean]>;
		home: Snippet;
		detail?: Snippet;
	} = $props();

	let wide = $state(false);
	onMount(() => {
		const mq = matchMedia('(min-width: 1024px)');
		const set = () => (wide = mq.matches);
		set();
		mq.addEventListener('change', set);
		return () => mq.removeEventListener('change', set);
	});

	// Picking a part brings a closed inspector back.
	$effect(() => {
		if (picked) open = true;
	});
</script>

<div
	class="shell"
	class:wide
	class:open={wide && open}
	style:--reserve={reserve}
	use:fitFrame={wide}
>
	<div class="main">
		{#if tools || (wide && !open)}
			<div class="tools">
				{#if tools}{@render tools()}{/if}
				{#if wide && !open}
					<span class="reopen">
						<Button variant="secondary" size="sm" icon="list" onclick={() => (open = true)}>
							Details
						</Button>
					</span>
				{/if}
			</div>
		{/if}
		<div class="stage">{@render stage(wide)}</div>
	</div>

	{#if wide}
		{#if open}
			<aside class="insp" aria-label={label}>
				<header>
					{#if picked}
						<IconButton
							icon="arrow-left"
							label="Back to the whole map"
							onclick={() => onclear?.()}
						/>
					{/if}
					<div class="titles">
						<h2>{picked ? detailTitle : homeTitle}</h2>
						{#if picked && detailSubtitle}<p>{detailSubtitle}</p>{/if}
					</div>
					<IconButton icon="close" label="Close details" onclick={() => (open = false)} />
				</header>
				<div class="scroll">
					{#if picked && detail}{@render detail()}{:else}{@render home()}{/if}
				</div>
			</aside>
		{/if}
	{:else}
		<div class="under">
			{#if narrow === 'inline' && picked && detail}
				<section class="block" aria-label={detailTitle}>
					<header>
						<div class="titles">
							<h2>{detailTitle}</h2>
							{#if detailSubtitle}<p>{detailSubtitle}</p>{/if}
						</div>
						<IconButton icon="close" label="Let go of it" onclick={() => onclear?.()} />
					</header>
					{@render detail()}
				</section>
			{/if}
			<section class="block" aria-label={homeTitle}>
				{@render home()}
			</section>
		</div>
	{/if}
</div>

{#if !wide && narrow === 'sheet' && detail}
	<Sheet
		bind:open={
			() => picked,
			(v) => {
				if (!v) onclear?.();
			}
		}
		title={detailTitle}
		subtitle={detailSubtitle}
	>
		{#if picked}{@render detail()}{/if}
	</Sheet>
{/if}

<style>
	.shell {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
	}
	.main {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
	}
	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
		min-width: 0;
	}
	.reopen {
		margin-left: auto;
	}
	/* Below 1024px: the picture is a share of the window, never the whole of it. */
	.stage {
		min-width: 0;
	}
	.under {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
	}
	.block {
		min-width: 0;
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
		overflow: clip;
	}
	header {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-2) var(--s-2) var(--s-4);
		border-bottom: 1px solid var(--ln);
	}
	.titles {
		flex: 1 1 auto;
		min-width: 0;
	}
	h2 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	.titles p {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}

	@media (min-width: 1024px) {
		.shell.wide {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			height: calc(var(--fit-h, 70dvh) - var(--reserve));
			min-height: 26rem;
		}
		.shell.wide.open {
			grid-template-columns: minmax(0, 1fr) 20rem;
		}
		.wide .main {
			min-height: 0;
		}
		.wide .stage {
			flex: 1 1 auto;
			height: auto;
			min-height: 0;
		}
		.insp {
			display: flex;
			flex-direction: column;
			min-width: 0;
			min-height: 0;
			border-radius: var(--r-lg);
			background: var(--sf);
			box-shadow: var(--e-1);
			overflow: clip;
		}
		.insp header:has(> :global(.ib:first-child)) {
			padding-left: var(--s-2);
		}
		.scroll {
			flex: 1 1 auto;
			min-height: 0;
			overflow-y: auto;
			overscroll-behavior: contain;
		}
	}
</style>
