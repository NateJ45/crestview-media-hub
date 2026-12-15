<script lang="ts">
	// A record's siblings beside it (DESIGN.md "List pane"): when a coordinator opens one person,
	// job, link list or picture, the list they came from stays on the left so they can hop to the
	// next without going back. It is a list of RECORDS, never pages: navigation stays in the
	// sidebar and the tabs. It shows only when the content area is wide enough (a container
	// query, so Large text and the sidebar are counted); narrower, a slim Previous / Next bar
	// over the record does the same job. J and K step through the list at every width.
	// Rows can carry a face, a job strip (colour beside the words in `meta`, never alone) and a
	// worded chip; `filters` adds chips over the list; `layout="grid"` draws pictures as tiles.
	// The row for this page carries aria-current and is scrolled into view inside the pane
	// (never the page). Arrows, Home and End move between rows.
	import type { Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { isTypingTarget, shortcutFor } from '#lib/shortcuts.js';
	import Avatar from './Avatar.svelte';
	import Badge from './Badge.svelte';
	import Chip from './Chip.svelte';
	import ChipRow from './ChipRow.svelte';
	import Field from './Field.svelte';
	import IconTile from './IconTile.svelte';
	import Icon from '../Icon.svelte';

	export type PaneLevel = 'trained' | 'learning' | 'none';
	export type PaneItem = {
		key: string;
		href: string;
		title: string;
		meta?: string;
		/** A worded chip; amber (`warn`) for "needs you", never red. */
		badge?: { label: string; tone: 'neutral' | 'ok' | 'warn' | 'info' };
		/** A small picture (the media library); decorative, the title says what it is. */
		thumb?: string;
		/** A person's rota name: their avatar leads the row. */
		face?: string;
		/** A job key (`sound`, `pp`...): the job's icon tile leads the row. */
		job?: string;
		/** One segment per job in the job's colour (tone), filled when trained, half when
		 * learning. Decorative: `meta` carries the same in words. */
		strip?: { tone: string; label: string; level: PaneLevel }[];
		/** Filter keys this row belongs to (see `filters`). */
		tags?: string[];
	};

	let {
		label,
		items,
		current,
		all,
		search = items.length > 8,
		filters = [],
		layout = 'rows',
		noun = 'item',
		stepsOnPhone = true,
		children
	}: {
		/** What the list is ("People on the rota"); the pane's heading. */
		label: string;
		items: readonly PaneItem[];
		/** The key of the record on screen. */
		current?: string;
		/** The whole list as its own page ("Table", "Grid"). */
		all?: { href: string; label: string };
		search?: boolean;
		/** Chips over the list; "All" (all rows) comes first on its own. */
		filters?: { key: string; label: string }[];
		layout?: 'rows' | 'grid';
		/** Said in the Previous / Next bar ("person", "picture"). */
		noun?: string;
		/** false: a phone gets no previous and next bar (the record's back link is the one control). */
		stepsOnPhone?: boolean;
		children: Snippet;
	} = $props();

	let q = $state('');
	let on = $state('');
	const count = (key: string) => items.filter((i) => i.tags?.includes(key)).length;
	const shown = $derived.by(() => {
		const w = q.trim().toLowerCase();
		return items.filter(
			(i) =>
				(!on || i.tags?.includes(on) || i.key === current) &&
				(!w || `${i.title} ${i.meta ?? ''}`.toLowerCase().includes(w))
		);
	});

	// Previous and next follow what the pane shows (its filter and search), and fall back to
	// the whole list when the record on screen is filtered out.
	const order = $derived(shown.some((i) => i.key === current) ? shown : items);
	const at = $derived(order.findIndex((i) => i.key === current));
	const prev = $derived(at > 0 ? order[at - 1] : null);
	const next = $derived(at >= 0 && at < order.length - 1 ? order[at + 1] : null);

	let list = $state<HTMLElement>();
	// Keep the current row in sight inside the pane's own scroll, without moving the page.
	$effect(() => {
		void current;
		void on;
		const el = list?.querySelector<HTMLElement>('[aria-current="page"]');
		if (!list || !el) return;
		const top = el.offsetTop - list.offsetTop;
		if (top < list.scrollTop || top + el.offsetHeight > list.scrollTop + list.clientHeight)
			list.scrollTop = top - list.clientHeight / 2 + el.offsetHeight / 2;
	});

	function keys(e: KeyboardEvent) {
		const links = [...(list?.querySelectorAll<HTMLAnchorElement>('a') ?? [])];
		const i = links.indexOf(document.activeElement as HTMLAnchorElement);
		if (i < 0) return;
		const cols = layout === 'grid' ? 2 : 1;
		const to =
			e.key === 'ArrowDown'
				? Math.min(i + cols, links.length - 1)
				: e.key === 'ArrowUp'
					? Math.max(i - cols, 0)
					: layout === 'grid' && e.key === 'ArrowRight'
						? Math.min(i + 1, links.length - 1)
						: layout === 'grid' && e.key === 'ArrowLeft'
							? Math.max(i - 1, 0)
							: e.key === 'Home'
								? 0
								: e.key === 'End'
									? links.length - 1
									: -1;
		if (to < 0) return;
		e.preventDefault();
		links[to].focus();
	}

	// J and K (the shortcut registry, #lib/shortcuts) step to the next and previous record,
	// never while typing or with a dialog open.
	function step(e: KeyboardEvent) {
		if (e.defaultPrevented) return;
		const sc = shortcutFor(e, {
			typing: isTypingTarget(e.target),
			inDialog: Boolean(document.querySelector('dialog[open]'))
		});
		if (sc !== 'next' && sc !== 'prev') return;
		const to = sc === 'next' ? next : prev;
		if (!to) return;
		e.preventDefault();
		goto(to.href);
	}
	const id = $props.id();
	const words = (s: NonNullable<PaneItem['strip']>) =>
		s.map((j) => `${j.label} ${j.level === 'none' ? 'not yet' : j.level}`).join(', ');
</script>

<svelte:window onkeydown={step} />

<div class="lp">
	<div class="lp-grid">
		<section class="pane" class:grid={layout === 'grid'} aria-labelledby="{id}-h">
			<div class="head">
				<h2 class="title" id="{id}-h">{label}</h2>
				{#if all}<a class="all press" href={all.href}>{all.label}</a>{/if}
			</div>
			{#if filters.length}
				<div class="chips">
					<ChipRow label="Show">
						<Chip label="All" selected={!on} onclick={() => (on = '')} />
						{#each filters as f (f.key)}
							<Chip
								label={f.label}
								count={count(f.key)}
								selected={on === f.key}
								onclick={() => (on = on === f.key ? '' : f.key)}
							/>
						{/each}
					</ChipRow>
				</div>
			{/if}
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
			<ul class="rows" bind:this={list} onkeydown={keys} data-vt-cards>
				{#each shown as i (i.key)}
					<li>
						{#if layout === 'grid'}
							<a
								href={i.href}
								class="tile press"
								aria-current={i.key === current ? 'page' : undefined}
								data-sveltekit-reset="false"
							>
								<span class="pic">
									{#if i.thumb}<img src={i.thumb} alt="" loading="lazy" />{:else}<span
											class="noimg"
											aria-hidden="true"
										>
											<Icon name="video" size={22} />
										</span>{/if}
								</span>
								<span class="cap">{i.title}</span>
								{#if i.meta}<span class="meta">{i.meta}</span>{/if}
								{#if i.badge}<span class="under">
										<Badge tone={i.badge.tone}>{i.badge.label}</Badge>
									</span>{/if}
							</a>
						{:else}
							<a
								href={i.href}
								class="row press"
								aria-current={i.key === current ? 'page' : undefined}
								data-sveltekit-reset="false"
							>
								{#if i.face}<Avatar name={i.face} size={32} />
								{:else if i.job}<IconTile sem="job-{i.job}" size="sm" />
								{:else if i.thumb}<img class="thumb" src={i.thumb} alt="" loading="lazy" />{/if}
								<span class="text">
									<span class="name">{i.title}</span>
									{#if i.strip}
										<span class="strip" aria-hidden="true">
											{#each i.strip as j (j.label)}
												<span
													class="seg lv-{j.level}"
													style:--segc="var(--{j.tone}solid, var(--{j.tone}))"
													title="{j.label}: {j.level === 'none' ? 'not yet' : j.level}"
												></span>
											{/each}
										</span>
										<span class="visually-hidden">{words(i.strip)}.</span>
									{/if}
									{#if i.meta}<span class="meta">{i.meta}</span>{/if}
									<!-- Beside a picture, a face or a job tile the title needs the width: the chip goes under it. -->
									{#if i.badge && (i.thumb || i.face || i.job)}<span class="under">
											<Badge tone={i.badge.tone}>{i.badge.label}</Badge>
										</span>{/if}
								</span>
								{#if i.badge && !i.thumb && !i.face && !i.job}<Badge tone={i.badge.tone}>
										{i.badge.label}
									</Badge>{/if}
							</a>
						{/if}
					</li>
				{:else}
					<li class="none">Nothing matches that.</li>
				{/each}
			</ul>
		</section>
		<div class="detail">
			{#if prev || next}
				<div
					class="stepper"
					class:wide={!stepsOnPhone}
					role="group"
					aria-label="Step through {label.toLowerCase()}"
				>
					{#if prev}
						<a class="stp press" href={prev.href} rel="prev">
							<Icon name="chevron" size={18} />
							<span class="stw">
								<span class="visually-hidden">{`Previous ${noun}: `}</span><span class="stn">
									{prev.title}
								</span>
							</span>
						</a>
					{:else}<span></span>{/if}
					<span class="pos">{at + 1} of {order.length}</span>
					{#if next}
						<a class="stp nx press" href={next.href} rel="next">
							<span class="stw">
								<span class="visually-hidden">{`Next ${noun}: `}</span><span class="stn">
									{next.title}
								</span>
							</span>
							<Icon name="chevron" size={18} />
						</a>
					{:else}<span></span>{/if}
				</div>
			{/if}
			{@render children()}
		</div>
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
	/* Below the pane's width: a slim Previous / Next bar over the record. */
	.stepper {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		align-items: center;
		gap: var(--s-2);
		/* Its own bar over the record: a hairline and a full step of room, so it never crowds
		   the record's back link and title (the detail's rhythm starts under it). */
		margin-bottom: var(--s-4);
		padding-bottom: var(--s-2);
		border-bottom: var(--ring-w-1) solid var(--ln);
		font-size: var(--t-sm);
	}
	.stp {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: 40px;
		min-width: 0;
		/* An inline-flex link would size to its words: keep it inside its grid column. */
		max-width: 100%;
		color: var(--ink2);
		text-decoration: none;
		border-radius: var(--r-sm);
		transition: color var(--dur-swap) var(--ease-out);
	}
	.stp:hover {
		color: var(--ink);
	}
	.stp :global(svg) {
		flex: none;
		transform: scaleX(-1);
	}
	.stp.nx {
		justify-self: end;
		text-align: right;
	}
	.stp.nx :global(svg) {
		transform: none;
	}
	.stw {
		min-width: 0;
		flex: 0 1 auto;
		overflow: hidden;
	}
	.stn {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.pos {
		color: var(--ink2);
		font-size: var(--t-xs);
		white-space: nowrap;
	}
	@media (pointer: coarse) {
		.stp {
			min-height: 44px;
		}
	}
	/* Wide enough for a list and a full record beside it: about 1280px at Standard text. */
	@container lp (min-width: 60rem) {
		.lp-grid {
			display: grid;
			grid-template-columns: 17rem minmax(0, 1fr);
			gap: var(--gutter);
			align-items: start;
		}
		.stepper {
			display: none;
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
	/* Very wide screens: a little more room for names and tiles. */
	@container lp (min-width: 110rem) {
		.lp-grid {
			grid-template-columns: 20rem minmax(0, 1fr);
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
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.all {
		font-size: var(--t-sm);
		color: var(--ink2);
		white-space: nowrap;
	}
	.chips {
		padding: 0 var(--s-3) var(--s-2);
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
	.grid .rows {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-2);
		align-content: start;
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
	.row:hover,
	.tile:hover {
		background: var(--sf2);
	}
	.row[aria-current='page'],
	.tile[aria-current='page'] {
		background: var(--youbg);
		box-shadow: inset 3px 0 0 var(--sky);
	}
	.tile[aria-current='page'] {
		box-shadow: 0 0 0 var(--ring-w-2) var(--sky);
	}
	.tile {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		padding: var(--s-1) var(--s-1) var(--s-2);
		border-radius: var(--r-sm);
		color: var(--ink);
		text-decoration: none;
		transition:
			background-color var(--dur-swap) var(--ease-out),
			box-shadow var(--dur-swap) var(--ease-out);
	}
	.pic {
		display: block;
		aspect-ratio: 4 / 3;
		border-radius: var(--r-sm);
		overflow: hidden;
		background: var(--sf2);
	}
	.pic img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}
	.noimg {
		display: grid;
		place-items: center;
		height: 100%;
		color: var(--ink2);
	}
	.cap {
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		overflow: hidden;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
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
	/* Two weights: regular, and semibold for the lit row. A long title wraps to a second line before it is cut. */
	.row[aria-current='page'] .name {
		font-weight: var(--w-semi);
	}
	.name {
		font-weight: var(--w-regular);
		line-height: var(--lh-snug);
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
	/* The job strip: one segment per job, its colour beside the words in `meta`. Trained is
	   solid, learning is half filled, not yet is an empty outline. */
	.strip {
		display: flex;
		gap: var(--s-1);
		margin: var(--s-1) 0 var(--s-h);
	}
	.seg {
		width: 14px;
		height: 6px;
		border-radius: var(--r-hair);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--segc);
	}
	.seg.lv-trained {
		background: var(--segc);
	}
	.seg.lv-learning {
		background: linear-gradient(90deg, var(--segc) 50%, transparent 50%);
	}
	.seg.lv-none {
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--ctl);
		opacity: 0.55;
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
		.row,
		.tile,
		.stp {
			transition: none;
		}
	}
	@media (max-width: 719.98px) {
		.stepper.wide {
			display: none;
		}
	}
</style>
