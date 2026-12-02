<script lang="ts">
	// A record's siblings beside it (DESIGN.md "List pane"): when a coordinator opens one person,
	// job, link list or picture, the list they came from stays on the left so they can hop to the
	// next without going back. It is a list of RECORDS, never pages: navigation stays in the
	// sidebar and the tabs. It shows only when the content area is wide enough (a container
	// query, so Large text and the sidebar are counted); narrower, the page is drawn alone and its
	// back link does the job. The row for this page carries aria-current and is scrolled into
	// view inside the pane (never the page). Arrows, Home and End move between rows.
	import type { Snippet } from 'svelte';
	import Badge from './Badge.svelte';
	import Field from './Field.svelte';

	export type PaneItem = {
		key: string;
		href: string;
		title: string;
		meta?: string;
		badge?: { label: string; tone: 'neutral' | 'ok' | 'warn' | 'info' };
		/** A small picture (the media library); decorative, the title says what it is. */
		thumb?: string;
	};

	let {
		label,
		items,
		current,
		all,
		search = items.length > 8,
		children
	}: {
		/** What the list is ("People on the rota"); the pane's heading. */
		label: string;
		items: readonly PaneItem[];
		/** The key of the record on screen. */
		current?: string;
		/** The whole list as its own page ("All 32 people"). */
		all?: { href: string; label: string };
		search?: boolean;
		children: Snippet;
	} = $props();

	let q = $state('');
	const shown = $derived.by(() => {
		const w = q.trim().toLowerCase();
		return w ? items.filter((i) => `${i.title} ${i.meta ?? ''}`.toLowerCase().includes(w)) : items;
	});

	let list = $state<HTMLElement>();
	// Keep the current row in sight inside the pane's own scroll, without moving the page.
	$effect(() => {
		void current;
		const el = list?.querySelector<HTMLElement>('[aria-current="page"]');
		if (!list || !el) return;
		const top = el.offsetTop - list.offsetTop;
		if (top < list.scrollTop || top + el.offsetHeight > list.scrollTop + list.clientHeight)
			list.scrollTop = top - list.clientHeight / 2 + el.offsetHeight / 2;
	});

	function keys(e: KeyboardEvent) {
		const links = [...(list?.querySelectorAll<HTMLAnchorElement>('a') ?? [])];
		const at = links.indexOf(document.activeElement as HTMLAnchorElement);
		if (at < 0) return;
		const to =
			e.key === 'ArrowDown'
				? Math.min(at + 1, links.length - 1)
				: e.key === 'ArrowUp'
					? Math.max(at - 1, 0)
					: e.key === 'Home'
						? 0
						: e.key === 'End'
							? links.length - 1
							: -1;
		if (to < 0) return;
		e.preventDefault();
		links[to].focus();
	}
	const id = $props.id();
</script>

<div class="lp">
	<div class="lp-grid">
		<section class="pane" aria-labelledby="{id}-h">
			<div class="head">
				<h2 class="title" id="{id}-h">{label}</h2>
				{#if all}<a class="all" href={all.href}>{all.label}</a>{/if}
			</div>
			{#if search}
				<div class="find">
					<Field
						id="{id}-q"
						label="Find in {label.toLowerCase()}"
						hideLabel
						type="search"
						icon="search"
						placeholder="Find"
						autocomplete="off"
						bind:value={q}
					/>
				</div>
			{/if}
			<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
			<ul class="rows" bind:this={list} onkeydown={keys}>
				{#each shown as i (i.key)}
					<li>
						<a
							href={i.href}
							class="row"
							aria-current={i.key === current ? 'page' : undefined}
							data-sveltekit-noscroll
						>
							{#if i.thumb}<img class="thumb" src={i.thumb} alt="" loading="lazy" />{/if}
							<span class="text">
								<span class="name">{i.title}</span>
								{#if i.meta}<span class="meta">{i.meta}</span>{/if}
								<!-- Beside a picture the title needs the width: the chip goes under it. -->
								{#if i.badge && i.thumb}<span class="under">
										<Badge tone={i.badge.tone}>{i.badge.label}</Badge>
									</span>{/if}
							</span>
							{#if i.badge && !i.thumb}<Badge tone={i.badge.tone}>{i.badge.label}</Badge>{/if}
						</a>
					</li>
				{:else}
					<li class="none">Nothing matches that.</li>
				{/each}
			</ul>
		</section>
		<div class="detail">{@render children()}</div>
	</div>
</div>

<style>
	.lp {
		container: lp / inline-size;
	}
	.pane {
		display: none;
	}
	.detail {
		min-width: 0;
	}
	/* Wide enough for a list and a full record beside it: about 1280px at Standard text. */
	@container lp (min-width: 60rem) {
		.lp-grid {
			display: grid;
			grid-template-columns: 17rem minmax(0, 1fr);
			gap: var(--gutter);
			align-items: start;
		}
		.pane {
			display: flex;
			flex-direction: column;
			position: sticky;
			top: calc(var(--rail-top, var(--rail-h)) + var(--gutter));
			max-height: calc(
				100dvh - var(--rail-top, var(--rail-h)) - 2 * var(--gutter) - 2 * var(--frame, 0px)
			);
			background: var(--sf);
			border-radius: var(--r-lg);
			box-shadow: var(--card-elev);
			overflow: hidden;
		}
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--s-2);
		padding: var(--s-3) var(--s-4) var(--s-2);
	}
	.title {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: 700;
		color: var(--ink2);
	}
	.all {
		font-size: var(--t-sm);
		color: var(--ink2);
		white-space: nowrap;
	}
	.find {
		padding: 0 var(--s-3) var(--s-2);
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0 var(--s-2) var(--s-2);
		overflow-y: auto;
		overscroll-behavior: contain;
		flex: 1;
		min-height: 0;
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		color: var(--ink);
		text-decoration: none;
		transition:
			background-color var(--dur-swap) var(--ease-out),
			box-shadow var(--dur-swap) var(--ease-out);
	}
	.row:hover {
		background: var(--sf2);
	}
	.row[aria-current='page'] {
		background: var(--youbg);
		box-shadow: inset 3px 0 0 var(--sky);
	}
	.row[aria-current='page'] .name {
		color: var(--ink);
	}
	.thumb {
		flex-shrink: 0;
		width: 2.5rem;
		height: 2.5rem;
		border-radius: var(--r-sm);
		object-fit: cover;
		background: var(--sf2);
	}
	.text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	/* A long title wraps to a second line before it is cut. */
	.name {
		font-weight: 600;
		line-height: 1.3;
		overflow: hidden;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}
	.meta {
		font-size: var(--t-xs);
		color: var(--ink2);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.under {
		display: flex;
		margin-top: var(--s-1);
	}
	.none {
		padding: var(--s-3);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	@media (prefers-reduced-motion: reduce) {
		.row {
			transition: none;
		}
	}
</style>
