<script lang="ts">
	// The inbox: filter chips, "New and waiting" and "Earlier", and from 1024px a second pane
	// with the picked item (below that it opens in a Sheet). The picked item lives in ?item=,
	// which is the canonical deep link, so a link in an email opens exactly this.
	// An unread row can be marked read from its "More" menu without opening it. A row answered
	// with one tap stays where it is for four seconds, showing the answer in words, and only then
	// regroups. Closing the sheet puts the list back where it was, focus on the row it came from.
	import { onMount, tick } from 'svelte';
	import { fade } from 'svelte/transition';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import { goto, invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import Icon from '../Icon.svelte';
	import {
		Badge,
		Button,
		Card,
		Chip,
		ChipRow,
		EmptyState,
		Sheet,
		Skeleton,
		Streamed
	} from '../ui/index.js';
	import NoticeDetail from './NoticeDetail.svelte';
	import NoticeRow from './NoticeRow.svelte';
	import DayGroups from '../team/DayGroups.svelte';
	import { postQuietly } from './send.js';
	import { ROLLBACK_WORDS } from '#lib/forms/enhance.js';
	import { Overlay } from '#lib/forms/overlay.svelte.js';
	import { listFlip, rise } from '#lib/motion.js';
	import { FILTERS, inFilter, isFilter, sortForBell, type NoticeItem } from '#lib/notices.js';
	import { viewTeam } from '#lib/team-focus.js';
	import { answerWords } from '#lib/meetings.js';
	import { SUNDAY_TEAM_WORDS, type ComingItem, type SundayTeam } from '#lib/coming-up.js';
	const TEAM_TONE: Record<SundayTeam, 'info' | 'photo' | 'worship'> = {
		av: 'info',
		creative: 'photo',
		worship: 'worship'
	};

	let {
		items: given,
		coming,
		today,
		onreadall
	}: {
		items: NoticeItem[];
		coming: Promise<ComingItem[] | null>;
		today: string;
		onreadall?: () => void;
	} = $props();

	// Read marks show at once (DESIGN.md "Saves that show at once"): the row loses its New
	// before the hub answers; a refusal puts it back (with an error toast from the row's menu).
	const reads = new Overlay<boolean>();
	const items = $derived(
		given.map((i) => (i.unread && reads.has(i.key) ? { ...i, unread: false } : i))
	);

	// The workspace's own team first (order only).
	const team = $derived(viewTeam(page.data, page.url.pathname));
	const asked = $derived(page.url.searchParams.get('g'));
	const filter = $derived(isFilter(asked) ? asked : 'all');
	const key = $derived(page.url.searchParams.get('item'));
	// Just answered: the row (as it was) and its words, held for a moment so nothing jumps.
	const HOLD_MS = 4000;
	const held = new SvelteMap<string, { item: NoticeItem; words: string }>();
	function hold(item: NoticeItem, words: string) {
		held.set(item.key, { item, words });
		setTimeout(() => held.delete(item.key), HOLD_MS);
	}
	const withHeld = $derived([
		...items,
		...[...held.values()].map((h) => h.item).filter((h) => !items.some((i) => i.key === h.key))
	]);
	const shown = $derived(withHeld.filter((i) => inFilter(i, filter)));

	// Opened on this visit: they stay where they were instead of jumping to "Earlier".
	const kept = new SvelteSet<string>();
	const fresh = (i: NoticeItem) =>
		i.unread || i.priority === 'answer' || kept.has(i.key) || held.has(i.key);
	const sections = $derived(
		[
			{ id: 'new', label: 'New and waiting', items: sortForBell(shown.filter(fresh), team) },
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
		reads.pending[k] = true;
		postQuietly('/my/for-you?/read', { item: k })
			.then(() => invalidate('hub:notices'))
			.catch(() => sent.delete(k))
			.finally(() => delete reads.pending[k]);
	});

	// "Mark as read" from the row's menu: it stays where it is until the page is opened again.
	function markRead(k: string) {
		if (sent.has(k)) return;
		sent.add(k);
		kept.add(k);
		void reads
			.run(k, true, async () => {
				const r = await postQuietly('/my/for-you?/read', { item: k });
				if (r.type !== 'success') throw new Error(ROLLBACK_WORDS);
				await invalidate('hub:notices');
			})
			.then((ok) => ok || sent.delete(k));
	}

	function href(next: { g?: string; item?: string | null }) {
		const q = new URLSearchParams();
		const g = next.g ?? filter;
		if (g !== 'all') q.set('g', g);
		if (next.item) q.set('item', next.item);
		const s = q.toString();
		return `/my/for-you${s ? `?${s}` : ''}`;
	}
	const count = (g: (typeof FILTERS)[number]['id']) => items.filter((i) => inFilter(i, g)).length;
	// Closing the sheet: the list keeps its place and focus goes back to the row it came from.
	async function close() {
		const from = key;
		await goto(href({ item: null }), { replace: true, reset: false });
		await tick();
		if (!from) return;
		for (const a of document.querySelectorAll<HTMLAnchorElement>('[data-row-link]'))
			if (new URL(a.href).searchParams.get('item') === from) return a.focus();
	}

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

<ChipRow label="Show" tour="notice-filters">
	{#each FILTERS as f (f.id)}
		<Chip
			href={href({ g: f.id, item: null })}
			label={f.label}
			count={f.id === 'answer' ? count(f.id) : undefined}
			selected={filter === f.id}
			replace
		/>
	{/each}
</ChipRow>

<div class="panes">
	<div class="listpane" data-tour="notice-list">
		{#if !sections.length}
			<div in:fade={{ duration: 160 }}>
				<Card>
					<EmptyState title="You're all caught up" icon="check" art="rest">
						{filter === 'all'
							? 'Cover asks, changes to your Sundays, news and meetings land here.'
							: 'Nothing of this kind right now.'}
					</EmptyState>
				</Card>
			</div>
		{/if}
		{#each sections as s (s.id)}
			<Card pad="flush" title={s.label} figure={s.items.length}>
				{#snippet action()}
					{#if s.id === 'new' && onreadall && items.some((i) => i.unread)}
						<Button variant="quiet" size="sm" onclick={onreadall}>Mark all read</Button>
					{/if}
				{/snippet}
				<ul>
					{#each s.items as item (item.key)}
						<li animate:listFlip in:rise out:fade={{ duration: 120 }}>
							<NoticeRow
								{item}
								detail
								href={href({ item: item.key })}
								selected={wide && inPane?.key === item.key}
								held={held.get(item.key)?.words}
								onread={() => markRead(item.key)}
								onanswered={(words) => hold(item, words)}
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

		<!-- Streams in after the list (docs/PERFORMANCE.md "Streaming"): the card keeps its place. -->
		<Streamed value={coming} words="What is coming up did not load.">
			{#snippet outline()}
				<Card tour="coming-up" pad="flush" title="Coming up">
					<Skeleton variant="words" lines={4} delay={0} label="Loading what is coming up" />
				</Card>
			{/snippet}
			{#snippet problem(said)}
				<Card tour="coming-up" title="Coming up">{@render said()}</Card>
			{/snippet}
			{#snippet children(list)}
				<Card tour="coming-up" pad="flush" title="Coming up" figure={list.length}>
					{#if list.length}
						<DayGroups items={list} {today} label="Coming up, by day">
							{#snippet row(c)}
								<li>
									<a
										class="meet"
										href={c.kind === 'meeting' ? href({ g: filter, item: c.key }) : c.href}
										data-sveltekit-reset="false"
									>
										<span class="what">
											<span class="t">{c.title}</span>
											{#if c.meta}<span class="m">{c.meta}</span>{/if}
										</span>
										{#if c.kind === 'meeting'}
											<Badge tone={c.answer === 'yes' ? 'ok' : 'neutral'}>
												{c.answer ? answerWords(c.answer) : 'Not yet'}
											</Badge>
										{:else if c.kind === 'sunday' && c.team}
											<!-- Whose Sunday it is, in the team's colour beside its name (package 5). -->
											<Badge tone={TEAM_TONE[c.team]}>{SUNDAY_TEAM_WORDS[c.team]}</Badge>
											{#if c.toAnswer}<Badge tone="warn">To confirm</Badge>{/if}
										{:else}
											<Badge tone="info">{c.kind === 'sunday' ? 'Sunday' : 'Shoot'}</Badge>
										{/if}
									</a>
								</li>
							{/snippet}
						</DayGroups>
					{:else}
						<p class="none">Nothing is planned yet.</p>
					{/if}
				</Card>
			{/snippet}
		</Streamed>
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
	.meet:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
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
		font-weight: var(--w-semi);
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
		font-weight: var(--w-semi);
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
