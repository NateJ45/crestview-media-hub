<script lang="ts">
	// The inbox: filter chips, "New and waiting" and "Earlier", and from 1024px a second pane
	// with the picked item (below that it opens in a Sheet). The picked item lives in ?item=,
	// which is the canonical deep link, so a link in an email opens exactly this.
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import { SvelteSet } from 'svelte/reactivity';
	import { goto, invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import Icon from '../Icon.svelte';
	import { Badge, Card, EmptyState, Sheet } from '../ui/index.js';
	import NoticeDetail from './NoticeDetail.svelte';
	import NoticeRow from './NoticeRow.svelte';
	import { postQuietly } from './send.js';
	import { listFlip, rise } from '#lib/motion.js';
	import { FILTERS, inFilter, isFilter, sortForBell, type NoticeItem } from '#lib/notices.js';
	import { answerWords, timeRange, type RsvpAnswer } from '#lib/meetings.js';
	import { shortDay } from '#lib/search/dates.js';

	interface Coming {
		slug: string;
		title: string;
		date: string;
		start: string;
		end: string;
		place: string;
		answer: RsvpAnswer | null;
	}

	let { items, coming }: { items: NoticeItem[]; coming: Coming[] } = $props();

	const asked = $derived(page.url.searchParams.get('g'));
	const filter = $derived(isFilter(asked) ? asked : 'all');
	const key = $derived(page.url.searchParams.get('item'));
	const shown = $derived(items.filter((i) => inFilter(i, filter)));

	// Opened on this visit: they stay where they were instead of jumping to "Earlier".
	const kept = new SvelteSet<string>();
	const fresh = (i: NoticeItem) => i.unread || i.priority === 'answer' || kept.has(i.key);
	const sections = $derived(
		[
			{ id: 'new', label: 'New and waiting', items: sortForBell(shown.filter(fresh)) },
			{ id: 'earlier', label: 'Earlier', items: shown.filter((i) => !fresh(i)) }
		].filter((s) => s.items.length > 0)
	);
	const picked = $derived(key ? items.find((i) => i.key === key) : undefined);
	// From 1024px the pane always shows something: the pick, else the first in the list.
	const inPane = $derived(picked ?? (key ? undefined : sections[0]?.items[0]));

	let wide = $state(true);
	let ready = $state(false);
	onMount(() => {
		const m = matchMedia('(min-width: 1024px)');
		const set = () => (wide = m.matches);
		set();
		ready = true;
		m.addEventListener('change', set);
		return () => m.removeEventListener('change', set);
	});

	// Opening an item marks it read.
	const sent = new Set<string>();
	$effect(() => {
		if (!ready || !picked || !picked.unread || sent.has(picked.key)) return;
		const k = picked.key;
		sent.add(k);
		kept.add(k);
		postQuietly('/my/for-you?/read', { item: k })
			.then(() => invalidate('hub:notices'))
			.catch(() => sent.delete(k));
	});

	function href(next: { g?: string; item?: string | null }) {
		const q = new URLSearchParams();
		const g = next.g ?? filter;
		if (g !== 'all') q.set('g', g);
		if (next.item) q.set('item', next.item);
		const s = q.toString();
		return `/my/for-you${s ? `?${s}` : ''}`;
	}
	const count = (g: (typeof FILTERS)[number]['id']) => items.filter((i) => inFilter(i, g)).length;
	const close = () => goto(href({ item: null }), { replace: true, reset: false });

	let sheetOpen = $state(false);
	$effect(() => {
		sheetOpen = ready && !wide && !!key;
	});
</script>

{#snippet gone()}
	<EmptyState title="That one is settled" icon="check">
		It has been answered, has passed or is no longer for you.
	</EmptyState>
{/snippet}

<nav class="chips" aria-label="Show">
	{#each FILTERS as f (f.id)}
		<a
			href={href({ g: f.id, item: null })}
			class="chip"
			aria-current={filter === f.id ? 'true' : undefined}
			data-sveltekit-reset="false"
			data-sveltekit-replacestate
		>
			{f.label}
			<span class="n">{count(f.id)}</span>
		</a>
	{/each}
</nav>

<div class="panes">
	<div class="listpane">
		{#if !sections.length}
			<div in:fade={{ duration: 160 }}>
				<Card>
					<EmptyState title="You're all caught up" icon="check">
						{filter === 'all'
							? 'Cover asks, changes to your Sundays, news and meetings land here.'
							: 'Nothing of this kind right now.'}
					</EmptyState>
				</Card>
			</div>
		{/if}
		{#each sections as s (s.id)}
			<Card pad="flush" title={s.label} figure={s.items.length}>
				<ul>
					{#each s.items as item (item.key)}
						<li animate:listFlip in:rise out:fade={{ duration: 120 }}>
							<NoticeRow
								{item}
								detail
								href={href({ item: item.key })}
								selected={wide && inPane?.key === item.key}
							/>
						</li>
					{/each}
				</ul>
			</Card>
		{/each}
		{#if sections.length && !sections.some((s) => s.id === 'new')}
			<p class="done"><Icon name="check" size={18} stroke={2.6} /> You're all caught up.</p>
		{/if}
	</div>

	<div class="side">
		<div class="pane">
			<Card pad="lg" title="Details">
				{#if inPane}
					{#key inPane.key}
						<div in:rise><NoticeDetail item={inPane} /></div>
					{/key}
				{:else if key}
					{@render gone()}
				{:else}
					<EmptyState title="Nothing picked" icon="inbox">Pick a line to see it here.</EmptyState>
				{/if}
			</Card>
		</div>

		<Card pad="flush" title="Coming up" figure={coming.length}>
			{#if coming.length}
				<ul>
					{#each coming as c (c.slug)}
						<li>
							<a
								class="meet"
								href={href({ g: filter, item: `meeting:${c.slug}` })}
								data-sveltekit-reset="false"
							>
								<span class="what">
									<span class="t">{c.title}</span>
									<span class="m">
										{shortDay(c.date)}, {timeRange(c)}{c.place ? `, ${c.place}` : ''}
									</span>
								</span>
								<Badge tone={c.answer === 'yes' ? 'ok' : 'neutral'}>
									{c.answer ? answerWords(c.answer) : 'Not yet'}
								</Badge>
							</a>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="none">No meetings are planned.</p>
			{/if}
		</Card>
	</div>
</div>

{#if !wide}
	<Sheet
		bind:open={
			() => sheetOpen,
			(v) => {
				sheetOpen = v;
				if (!v && key) close();
			}
		}
		title="Details"
	>
		{#if picked}<NoticeDetail item={picked} />{:else}{@render gone()}{/if}
	</Sheet>
{/if}

<style>
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: inset 0 0 0 1px var(--ln2);
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: 600;
		text-decoration: none;
		transition:
			background-color var(--dur-1) var(--press),
			color var(--dur-1) var(--press);
	}
	.chip:hover {
		background: var(--sf2);
	}
	.chip[aria-current='true'] {
		background: var(--accbg);
		color: var(--acc);
		box-shadow: inset 0 0 0 2px var(--acc);
	}
	.chip:focus-visible,
	.meet:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.n {
		color: var(--ink3);
		font-size: var(--t-xs);
		font-weight: 700;
	}
	.panes {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--gutter);
		align-items: start;
	}
	.listpane,
	.side {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
		min-width: 0;
	}
	.pane {
		display: none;
	}
	@media (min-width: 1024px) {
		.panes {
			grid-template-columns: minmax(0, 6fr) minmax(0, 5fr);
		}
		.pane {
			display: block;
		}
		.side {
			position: sticky;
			top: calc(var(--rail-top) + var(--gutter));
		}
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li + li {
		border-top: 1px solid var(--ln);
	}
	.done {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		color: var(--ink2);
		font-weight: 600;
	}
	.meet {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		min-height: var(--row-list);
		padding: var(--s-2) var(--card-pad);
		color: var(--ink);
		text-decoration: none;
	}
	.meet:hover {
		background: var(--sf2);
	}
	.what {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.t {
		font-weight: 600;
	}
	.m,
	.none {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.none {
		padding: var(--s-3) var(--card-pad) var(--card-pad);
	}
</style>
