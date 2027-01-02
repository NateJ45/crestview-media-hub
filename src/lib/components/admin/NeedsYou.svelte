<script lang="ts">
	// The overview's first card: what is waiting on a leader, one row per piece of work, grouped
	// by when (Today, This Sunday, Later). A row a leader can settle in place (a gap, a swap, a
	// fault, an enquiry, a chat report: `decide`) opens its decision: ONE sheet on a phone, the pane beside the
	// list from 1024px, where the first row is already open and the arrow keys move down the
	// list. Every other row opens the same sheet or pane with one button to the page that settles it
	// (calmer hub step 3: so "Remind me later" is on every row, a phone too). Each row ends in ONE plain word for
	// what it asks of the leader (`rowAction`: Fill, Answer, Approve, Open). "Remind me later" under the open
	// decision (SnoozeBar) puts a row away for this leader only until its day (queue-snooze.ts); the
	// Snoozed filter lists those rows with "Bring back". Calmer hub build step 3. The one "Show" menu
	// appears only when two or more groups have rows, or the leader leads two teams (step 6: one
	// filter menu, no chip rows, no docked button). A settled row leaves the
	// list and focus moves to the next one. Nothing waiting at all is a calm "All clear".
	// Package 5 of the flow audit (2026-12-11): the card opens with the one "is Sunday covered?"
	// line (`cover`, sunday-cover.ts), people who are waiting come first in each group and are
	// never folded away on a phone, and someone who leads two or more teams gets "All teams"
	// beside their own desk (`allTeams`, team-queue.ts), each row wearing its team.
	// DESIGN.md "Coordinator overview" and "Filling a gap, Needs you and the long lists".
	import { onMount, tick } from 'svelte';
	import {
		QUEUE_TEAM_LABELS,
		rowAction,
		QUEUE_WHEN,
		dayQueue,
		type QueueItem,
		type QueueTeam,
		countedRows,
		type QueueWhen
	} from '#lib/admin-queue.js';
	import { teamWords, type TeamQueueItem } from '#lib/team-queue.js';
	import { Late } from '#lib/late.svelte.js';
	import { hiddenNow } from '#lib/queue-snooze.js';
	import { fmtDay } from '#lib/admin-format.js';
	import type { SundayCover } from '#lib/sunday-cover.js';
	import type { WeekGroup } from '#lib/server/admin-data.js';
	import type { AdminOffer } from '#lib/server/slot-offers.js';
	import type { AdminSwap } from '#lib/server/swaps.js';
	import {
		ActionButton,
		Button,
		Card,
		EmptyState,
		IconTile,
		Sheet,
		ViewMenu
	} from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import { appear, leave } from '#lib/motion.js';
	import { toast } from '#lib/toast.svelte.js';
	import type { Action } from '#lib/components/ui/action.js';
	import SnoozeBar from './SnoozeBar.svelte';
	import { postAction } from '#lib/forms/enhance.js';
	import QueueDecision, {
		type QueueChatReport,
		type QueueEnquiry,
		type QueueFault
	} from './QueueDecision.svelte';

	let {
		items: ownItems,
		allTeams = null,
		cover = null,
		coverHref = '',
		clear = 'Every job for the next eight weeks has a name, and nobody is waiting on you.',
		weeks = [],
		offers = [],
		swaps = [],
		faults = [],
		chatReports = [],
		enquiries = [],
		canEdit = false,
		canApprove = false,
		may = () => ({ edit: canEdit, approve: canApprove }),
		inTurn = false,
		dayOf = null,
		snoozes = {},
		today = '',
		now = 0,
		bare = false,
		class: extra = ''
	}: {
		items: QueueItem[];
		/** Every team's rows, for someone who leads two or more (mergeDesks); null = one team. */
		allTeams?: TeamQueueItem[] | null;
		/** The next service day's cover: the card's first line. */
		cover?: SundayCover | null;
		/** Where "See who" opens (that Sunday on the Schedule). */
		coverHref?: string;
		/** The calm line when nothing waits (the Worship workspace says it for the band). */
		clear?: string;
		weeks?: WeekGroup[];
		offers?: AdminOffer[];
		swaps?: AdminSwap[];
		faults?: QueueFault[];
		chatReports?: QueueChatReport[];
		enquiries?: QueueEnquiry[];
		canEdit?: boolean;
		canApprove?: boolean;
		/** What may be changed on a row of these teams, where the list holds more than one team's. */
		may?: (teams: readonly QueueTeam[]) => { edit: boolean; approve: boolean };
		/** "Ask in turn" is switched on (hub setting). */
		inTurn?: boolean;
		/** Today (yyyy-mm-dd) on a service day: only today's rows until "Later" is opened. */
		dayOf?: string | null;
		/** This leader's put-off rows: row id to the day it comes back (queue-snooze.ts). */
		snoozes?: Record<string, string>;
		/** Today, yyyy-mm-dd, the hub's own day (the server's `todayIso`). */
		today?: string;
		now?: number;
		/** No card heading and no count: the page's own title and line say them (the Needs you page). */
		bare?: boolean;
		class?: string;
	} = $props();

	/** All teams (the default for someone who leads several) or one of them. */
	let scope = $state<'all' | QueueTeam>('all');
	const multi = $derived(!!allTeams);
	const everyRow = $derived<(QueueItem & { teams?: QueueTeam[] })[]>(
		!multi
			? ownItems
			: scope === 'all'
				? allTeams!
				: allTeams!.filter((i) => i.teams.includes(scope as QueueTeam))
	);
	/** The teams that have rows, in desk order: one choice each in the Show menu. */
	const teamsHere = $derived(
		(['av', 'creative', 'worship'] as const).filter((t) =>
			allTeams?.some((i) => i.teams.includes(t))
		)
	);
	// Rows this leader put off leave the list (and the count) until their day, or the row's own day.
	const away = (i: QueueItem) => !!today && hiddenNow(i, snoozes[i.id], today);
	const items = $derived(everyRow.filter((i) => !away(i)));
	const snoozed = $derived(everyRow.filter(away));
	/** The Snoozed filter: only the put-off rows, each with "Bring back". */
	let showSnoozed = $state(false);
	$effect(() => {
		if (!snoozed.length) showSnoozed = false;
	});
	async function bringBack(q: QueueItem) {
		try {
			await postAction('?/bringBack', { id: q.id });
			toast.show({ message: 'Back in your list.', tone: 'ok' });
		} catch (e) {
			toast.show({
				message: e instanceof Error ? e.message : 'That did not go through.',
				tone: 'error'
			});
		}
	}
	let only = $state<QueueWhen | null>(null);
	let opened = $state<QueueWhen[]>([]);
	/** The row whose decision is showing: in the sheet (phone) or the pane (desktop). */
	let picked = $state<string | null>(null);
	let sheetOpen = $state(false);
	/** Catch up: the rows already passed (settled, asked or skipped); null = not catching up. */
	let passed = $state<string[] | null>(null);
	let wide = $state(false);
	let actions = $state<Action[]>([]);
	let listEl = $state<HTMLElement>();
	let paneEl = $state<HTMLElement>();
	// Desktop: the list scrolls in itself, so it says how many rows are under its foot rather
	// than ending on half a row with nothing to show there is more.
	let below = $state(0);
	let moreEl = $state<HTMLElement>();
	function countBelow() {
		const el = listEl;
		if (!el || !wide) return void (below = 0);
		const foot = el.getBoundingClientRect().bottom - (moreEl?.offsetHeight ?? 0) + 4;
		below = [...el.querySelectorAll('li')].filter(
			(li) => li.getBoundingClientRect().bottom > foot
		).length;
	}
	function showBelow() {
		const el = listEl;
		if (!el) return;
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		el.scrollBy({
			top: el.clientHeight - (moreEl?.offsetHeight ?? 0) - 48,
			behavior: calm ? 'auto' : 'smooth'
		});
	}
	$effect(() => {
		const el = listEl;
		void [flat.length, wide, opened.length];
		if (!el) return;
		tick().then(countBelow);
		el.addEventListener('scroll', countBelow, { passive: true });
		const ro = new ResizeObserver(countBelow);
		ro.observe(el);
		return () => {
			el.removeEventListener('scroll', countBelow);
			ro.disconnect();
		};
	});

	// Somebody new is waiting: what answers them is fetched while the page is idle, so their row opens at once.
	const answer = new Late(() => import('./SignupAnswer.svelte'));
	$effect(() => {
		if (enquiries.length) answer.soon();
	});

	onMount(() => {
		const mq = matchMedia('(min-width: 1024px)');
		const set = () => (wide = mq.matches);
		set();
		mq.addEventListener('change', set);
		return () => mq.removeEventListener('change', set);
	});

	// On a service day the list keeps to today; the rest folds under one "Later" line until
	// it is asked for (`dayQueue`).
	const split = $derived(dayOf ? dayQueue(items, dayOf) : null);
	let showLater = $state(false);
	const waitingLater = $derived(split?.later.filter((i) => i.waiting).length ?? 0);
	const inPlay = $derived(
		split ? (showLater ? [...split.today, ...split.later] : split.today) : items
	);
	const counts = $derived(
		QUEUE_WHEN.map((g) => ({ ...g, n: inPlay.filter((i) => i.when === g.when).length }))
	);
	const live = $derived(counts.filter((c) => c.n > 0));
	const shown = $derived(only ? inPlay.filter((i) => i.when === only) : inPlay);
	// A phone shows the first three of each group (the lead stays one screen); a desk shows eight.
	// A person who is waiting is never folded away: only checks are (flow audit package 5).
	const SHOWN = $derived(wide ? 8 : 3);
	const isOpen = (w: QueueWhen) => opened.includes(w);
	const groups = $derived(
		QUEUE_WHEN.map((g) => {
			const rows = shown.filter((i) => i.when === g.when);
			const room = Math.max(0, SHOWN - rows.filter((r) => r.waiting).length);
			let checks = 0;
			const list = isOpen(g.when) ? rows : rows.filter((r) => r.waiting || checks++ < room);
			return { ...g, rows, list };
		}).filter((g) => g.rows.length > 0)
	);
	/** The rows on screen, in order: what the arrow keys and "the next row" walk. */
	const flat = $derived(groups.flatMap((g) => g.list));
	const thing = (n: number) => `${n} ${n === 1 ? 'thing' : 'things'}`;

	// Catch up walks what is left of the list, in order.
	const left = $derived(passed ? shown.filter((i) => !passed!.includes(i.id)) : []);
	const catching = $derived(passed !== null);
	const current = $derived(
		catching ? (left[0] ?? null) : (items.find((i) => i.id === picked) ?? null)
	);

	// Desktop: a row is always open in the pane, the first one to begin with. When the open row
	// is settled and leaves, the one that took its place opens.
	let lastIndex = 0;
	$effect(() => {
		if (!wide || catching) return;
		const i = flat.findIndex((r) => r.id === picked);
		if (i >= 0) lastIndex = i;
		else picked = flat[Math.min(lastIndex, flat.length - 1)]?.id ?? null;
	});
	// Phone: the open row was settled (by this leader or someone else), so the sheet has nothing
	// to show. Close it and put focus on the row that took its place.
	$effect(() => {
		if (wide || catching || !sheetOpen) return;
		if (!items.some((i) => i.id === picked)) void closeAndFocus();
	});
	$effect(() => {
		if (!sheetOpen && !wide) {
			passed = null;
			actions = [];
		}
	});

	function rows(): HTMLElement[] {
		return [...(listEl?.querySelectorAll<HTMLElement>('.row.link') ?? [])];
	}
	async function focusRow(i: number) {
		await tick();
		const all = rows();
		const el = all[Math.min(i, all.length - 1)];
		if (el) el.focus();
		else document.getElementById('queue')?.focus();
	}
	async function closeAndFocus() {
		const i = Math.max(0, lastIndex);
		sheetOpen = false;
		// The data reloads after a decision; wait for the list to redraw before finding the row.
		await tick();
		setTimeout(() => void focusRow(i), 0);
	}
	function pick(q: QueueItem) {
		lastIndex = flat.findIndex((r) => r.id === q.id);
		picked = q.id;
		passed = null;
		if (!wide) sheetOpen = true;
	}
	function done() {
		if (catching) passed = [...(passed ?? []), ...(current ? [current.id] : [])];
		else if (!wide) void closeAndFocus();
		// Desktop: the row leaves with the reload and the next one opens (the effect above); a row
		// that stays (an ask sent) stays open, now showing who was asked.
	}
	function onkeydown(e: KeyboardEvent) {
		if (!wide || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter')) return;
		const i = flat.findIndex((r) => r.id === picked);
		if (e.key === 'Enter') {
			// The row is already open in the pane: Enter moves into it.
			if ((e.target as HTMLElement).closest('.row')) {
				e.preventDefault();
				paneEl?.focus();
			}
			return;
		}
		const next = flat[i + (e.key === 'ArrowDown' ? 1 : -1)];
		if (!next) return;
		e.preventDefault();
		picked = next.id;
		void focusRow(flat.indexOf(next));
	}

	/** For the page's `snapshot`: the filter, the opened groups and the open row survive Back. */
	export function capture() {
		return { only, opened, picked, scope, sheet: sheetOpen && !catching };
	}
	export function restore(s: ReturnType<typeof capture> | undefined) {
		if (!s) return;
		only = s.only;
		scope = s.scope && teamsHere.some((t) => t === s.scope) ? s.scope : 'all';
		opened = s.opened ?? [];
		picked = s.picked;
		if (s.sheet && items.some((i) => i.id === s.picked)) sheetOpen = true;
	}

	const at = $derived(flat.findIndex((r) => r.id === picked));
	// The pane's "3 of 16" counts every row the page header counts (not just the ones drawn).
	const counted = $derived(countedRows(only ? shown : items, only ?? null));
	const countAt = $derived(counted.findIndex((r) => r.id === picked));
	const whenWords = (w: QueueWhen) => QUEUE_WHEN.find((g) => g.when === w)?.label ?? '';

	const place = $derived(
		catching && current
			? `${(passed?.length ?? 0) + 1} of ${(passed?.length ?? 0) + left.length}`
			: ''
	);
</script>

{#snippet decision(q: QueueItem & { teams?: QueueTeam[] })}
	{@const rights = may(q.teams ?? [])}
	<QueueDecision
		item={q}
		{weeks}
		{offers}
		{swaps}
		{faults}
		{chatReports}
		{enquiries}
		canEdit={rights.edit}
		canApprove={rights.approve}
		{inTurn}
		{now}
		bind:actions
		ondone={done}
	/>
	{#if today}
		<SnoozeBar id={q.id} date={q.date} {today} ondone={done} />
	{/if}
{/snippet}

{#snippet foot()}
	{#each actions as a, i (a.label)}
		<ActionButton action={a} variant={i === 0 && !a.secondary ? 'primary' : 'secondary'} />
	{/each}
{/snippet}

{#snippet coverLine()}
	{#if cover}
		<!-- "Is Sunday covered?" in the same words as the Coverage lamp, the Schedule and This
		     Sunday (sunday-cover.ts). -->
		<p class="cover" class:short={cover.open > 0}>
			<span class="cl">{cover.line}</span>
			{#if coverHref}<a href={coverHref}>See who</a>{/if}
		</p>
	{/if}
{/snippet}

{#snippet filter()}
	<!-- One filter menu: when the queue is the team's, which part of it; for someone who leads two or
	     more teams, which team too (calmer hub step 6: never two chip rows). -->
	<ViewMenu
		label="Show"
		short
		value={only ? `when:${only}` : scope !== 'all' ? `team:${scope}` : 'all'}
		options={[
			{
				value: 'all',
				label: multi ? 'All teams' : 'Everything',
				count: multi ? (allTeams ?? []).filter((i) => !away(i)).length : inPlay.length
			},
			...teamsHere.map((t) => ({
				value: `team:${t}`,
				label: QUEUE_TEAM_LABELS[t],
				count: (allTeams ?? []).filter((i) => i.teams.includes(t) && !away(i)).length
			})),
			...live.map((c) => ({ value: `when:${c.when}`, label: c.label, count: c.n }))
		]}
		onpick={(v) => {
			if (v === 'all') ((scope = 'all'), (only = null));
			else if (v.startsWith('team:')) ((scope = v.slice(5) as QueueTeam), (only = null));
			else only = v.slice(5) as QueueWhen;
		}}
	/>
{/snippet}

<Card
	tour="needs-you"
	class={extra}
	sem="needs"
	elevation="lifted"
	title={bare ? undefined : 'Needs you'}
	label={bare ? 'Needs you' : undefined}
	titleId="queue"
	figure={!bare && items.length ? thing(items.length) : undefined}
	figureTone="sky"
	pad="flush"
	action={!bare && (multi || live.length >= 2) && !showSnoozed ? filter : undefined}
>
	{@render coverLine()}
	{#if bare && (multi || live.length >= 2) && !showSnoozed && items.length}
		<div class="filter" class:solo={!multi}>{@render filter()}</div>
	{/if}
	{#if showSnoozed}
		<div class="snoozed">
			<p class="sn-head">
				<span>Snoozed: {thing(snoozed.length)}, back in your list on their day.</span>
				<Button size="sm" variant="quiet" onclick={() => (showSnoozed = false)}>
					Back to the list
				</Button>
			</p>
			<ul class="ui-list" aria-label="Snoozed">
				{#each snoozed as q (q.id)}
					<li in:appear out:leave>
						<div class="row sn-row">
							<IconTile sem="need-{q.key}" plain />
							<span class="text">
								<span class="title">{q.title}</span>
								<span class="meta">Back {fmtDay(snoozes[q.id] ?? '')}. {q.detail}</span>
							</span>
							<Button size="sm" variant="secondary" onclick={() => bringBack(q)}>
								Bring back<span class="visually-hidden">: {q.title}</span>
							</Button>
						</div>
					</li>
				{/each}
			</ul>
		</div>
	{:else if items.length === 0}
		<EmptyState kind="done" title="All clear" icon="check" compact>
			{snoozed.length ? 'Nothing needs you right now.' : clear}
		</EmptyState>
		{#if snoozed.length}
			<p class="putoff">
				<span>Snoozed: {thing(snoozed.length)}</span>
				<Button size="sm" variant="quiet" onclick={() => (showSnoozed = true)}>
					Show<span class="visually-hidden"> snoozed things</span>
				</Button>
			</p>
		{/if}
	{:else}
		<div class="panes" class:wide>
			<!-- svelte-ignore a11y_no_static_element_interactions (arrow keys move between the row buttons inside) -->
			<div class="list" bind:this={listEl} {onkeydown}>
				{#each groups as g (g.when)}
					<section aria-label={g.label}>
						<h3 class="gh">{g.label} <span class="gn">{g.rows.length}</span></h3>
						<ul class="ui-list" aria-label={g.label}>
							{#each g.list as q (q.id)}
								<!-- Every row opens its decision in place (the pane, or the sheet on a phone), a page
								     row too, so "Remind me later" is on every row and its button names the page. -->
								<li class:selected={wide && picked === q.id} in:appear out:leave>
									<button
										type="button"
										class="row link"
										aria-current={wide && picked === q.id ? 'true' : undefined}
										onclick={() => pick(q)}
									>
										<IconTile sem="need-{q.key}" plain />
										<span class="text">
											<span class="title">{q.title}</span>
											<span class="meta">
												<span class="k" class:now={q.when === 'today'}>{q.kind}</span>
												{#if multi && scope === 'all' && q.teams?.length}<span class="team">
														{teamWords(q.teams)}
													</span>{/if}
												{q.detail}
											</span>
										</span>
										{#if q.ago}<span class="ago">{q.ago}</span>{/if}
										<span class="act">{rowAction(q)}</span>
										{#if !wide}
											<span class="chev" aria-hidden="true"><Icon name="chevron" size={20} /></span>
										{/if}
									</button>
								</li>
							{/each}
						</ul>
						{#if g.rows.length > SHOWN && !isOpen(g.when)}
							<p class="moreline">
								<Button size="sm" variant="quiet" onclick={() => (opened = [...opened, g.when])}>
									Show {g.rows.length - SHOWN} more<span class="visually-hidden">
										under {g.label}
									</span>
								</Button>
							</p>
						{/if}
					</section>
				{/each}
				{#if split && split.later.length && only === null}
					{#if !split.today.length && !showLater}
						<p class="nothing">Nothing for today.</p>
					{/if}
					<p class="later">
						<span>
							Later: {thing(split.later.length)}{#if waitingLater}, {waitingLater} with someone waiting{/if}
						</span>
						<Button
							size="sm"
							variant="quiet"
							aria-expanded={showLater}
							onclick={() => (showLater = !showLater)}
						>
							{showLater ? 'Hide' : 'Show'}<span class="visually-hidden"> later things</span>
						</Button>
					</p>
				{/if}
				{#if snoozed.length}
					<p class="putoff" data-tour="snoozed">
						<span>Snoozed: {thing(snoozed.length)}</span>
						<Button size="sm" variant="quiet" onclick={() => (showSnoozed = true)}>
							Show<span class="visually-hidden"> snoozed things</span>
						</Button>
					</p>
				{/if}
				{#if wide && below > 0}
					<button type="button" class="below" bind:this={moreEl} onclick={showBelow}>
						{below} more below
						<Icon name="chevron" size={16} stroke={2.4} />
					</button>
				{/if}
			</div>
			{#if wide}
				<section class="pane" aria-label="The open row" tabindex="-1" bind:this={paneEl}>
					{#if current}
						<header>
							<IconTile sem="need-{current.key}" size="lg" plain />
							<div class="ph">
								<p class="kind">{current.kind} · {whenWords(current.when)}</p>
								<h3>{current.title}</h3>
							</div>
						</header>
						<div class="pbody">{@render decision(current)}</div>
						<div class="pfoot">
							{@render foot()}
							{#if counted.length > 1 && countAt >= 0}
								<span class="where">{countAt + 1} of {counted.length}</span>
							{/if}
						</div>
					{/if}
				</section>
			{/if}
		</div>
	{/if}
</Card>

{#if !wide}
	<Sheet
		bind:open={sheetOpen}
		title={current?.title ?? (catching ? 'Nothing waiting' : 'Needs you')}
		subtitle={current
			? [place, current.decide ? current.detail : current.kind].filter(Boolean).join(' · ')
			: undefined}
		closeLabel="Close"
	>
		{#if current}
			{#key current.id}{@render decision(current)}{/key}
		{:else if catching}
			<EmptyState kind="done" title="Nothing waiting" icon="check" compact>
				That was the last one. Anything you skipped stays in the list.
			</EmptyState>
		{/if}
		{#snippet footer()}
			{#if current}
				{@render foot()}
				{#if catching}
					<Button variant="quiet" onclick={done}>Skip</Button>
				{/if}
			{:else}
				<Button onclick={() => (sheetOpen = false)}>Close</Button>
			{/if}
		{/snippet}
	</Sheet>
{/if}

<style>
	/* When the card leads a page that has no grid gap (the Worship home), it keeps one gutter. */
	:global(.needs-first) {
		margin-bottom: var(--gutter);
	}
	.filter {
		padding: var(--s-3) var(--card-pad);
		border-bottom: 1px solid var(--ln);
	}
	/* The one "is Sunday covered?" line: plain words, a link to who is on. */
	.cover {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-1) var(--s-3);
		margin: 0;
		padding: var(--s-3) var(--card-pad);
		border-bottom: 1px solid var(--ln);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.cover .cl {
		font-weight: var(--w-semi);
		color: var(--ink);
	}
	.cover.short .cl {
		color: var(--warn);
	}
	.team {
		color: var(--ink);
	}
	.team::after {
		content: ' ·';
		color: var(--ink3);
	}
	.gh {
		display: flex;
		align-items: baseline;
		gap: var(--s-2);
		margin: 0;
		padding: var(--s-3) var(--card-pad) var(--s-1);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--ink2);
	}
	.gn {
		color: var(--ink3);
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
	}
	section + section {
		border-top: 1px solid var(--ln);
	}
	/* One row: the kind's tile, what it is, then the kind in a word and one line of why. */
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--row-list);
		padding: var(--s-2) var(--card-pad);
		border: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		text-align: left;
		text-decoration: none;
		cursor: pointer;
		transition: background-color var(--dur-1) var(--press);
	}
	.row:hover {
		background: var(--sf2);
	}
	.row:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: -3px; /* raw-ok: the ring sits inside the row */
	}
	li + li {
		border-top: 1px solid var(--ln);
	}
	.selected .row {
		background: var(--accbg);
		box-shadow: inset var(--ring-w-3) 0 0 var(--acc); /* raw-ok: the open row's accent edge */
	}
	.text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
	}
	.title,
	.meta {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.title {
		-webkit-line-clamp: 2;
		line-clamp: 2;
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
	}
	.meta {
		-webkit-line-clamp: 2;
		line-clamp: 2;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.k {
		color: var(--ink);
	}
	.k::after {
		content: ' ·';
		color: var(--ink3);
	}
	.k.now {
		color: var(--warn);
	}
	/* The one plain word the row asks of the leader: it reads as the row's button, the whole row is the target. */
	.act {
		flex: none;
		font-size: var(--t-sm);
		color: var(--acc);
	}
	.putoff,
	.sn-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-1) var(--s-3);
		margin: 0;
		padding: var(--s-2) var(--card-pad);
		border-top: 1px solid var(--ln);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.sn-head {
		border-top: 0;
		border-bottom: 1px solid var(--ln);
	}
	.sn-row {
		cursor: default;
	}
	.sn-row:hover {
		background: transparent;
	}
	.ago {
		flex: none;
		font-size: var(--t-xs);
		color: var(--ink3);
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
	}
	.chev {
		flex: none;
		display: inline-grid;
		color: var(--ink3);
	}
	.moreline {
		margin: 0;
		padding: var(--s-1) var(--card-pad) var(--s-2);
	}
	/* Desktop: an inbox. The list keeps its own scroll, so the open row's decision and its
	   buttons stay beside it however long the list is. */
	.panes.wide {
		--cap: clamp(
			20rem,
			calc(100dvh - 20rem),
			40rem
		); /* raw-ok: the inbox's height, list and pane alike */
		display: grid;
		grid-template-columns: minmax(20rem, 26rem) minmax(0, 1fr); /* raw-ok: the list column */
	}
	.panes.wide .list {
		max-height: var(--cap);
		overflow-y: auto;
		overscroll-behavior: contain;
		border-right: 1px solid var(--ln);
		min-width: 0;
	}
	/* The list's foot while rows wait under it: a whole bar with a count, never half a row. */
	.below {
		position: sticky;
		bottom: 0;
		z-index: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-1);
		width: 100%;
		min-height: var(--tap);
		border: 0;
		border-top: 1px solid var(--ln);
		background: var(--sf2);
		color: var(--acc);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		cursor: pointer;
	}
	/* The row passing under the bar fades out instead of being cut. */
	.below::before {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		bottom: 100%;
		height: var(--s-6);
		background: linear-gradient(to bottom, transparent, var(--sf));
		pointer-events: none;
	}
	.below :global(svg) {
		transform: rotate(90deg);
	}
	.below:hover {
		background: var(--accbg);
	}
	.below:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	/* Phones (2026-12-06, DESIGN.md "Leaders on a phone"): the group headings already split the
	   list, so the chip band goes; a row is the title and ONE muted line, with room around it. */
	/* Narrow phones: the row's one word says what it asks, so the age and the chevron give the
	   title the width (a 320px screen at Large text had room for four letters of it). */
	@media (max-width: 479.98px) {
		.ago,
		.chev {
			display: none;
		}
	}
	@media (max-width: 639.98px) {
		/* One desk: the groups' own headings do the splitting. Two teams: the Show menu stays, it sets the count. */
		.filter.solo {
			display: none;
		}
		/* The team scope is a real choice (it sets the count), so it stays on a phone. */
		.gh {
			padding-top: var(--s-4);
		}
		.row {
			padding-block: var(--s-3);
		}
		.meta {
			-webkit-line-clamp: 1;
			line-clamp: 1;
		}
		.moreline {
			padding-bottom: var(--s-3);
		}
	}
	.later,
	.nothing {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-1) var(--s-3);
		margin: 0;
		padding: var(--s-2) var(--s-4);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.later {
		border-top: 1px solid var(--ln);
	}
	.wide .meta {
		-webkit-line-clamp: 1;
		line-clamp: 1;
	}
	.pane {
		display: flex;
		flex-direction: column;
		min-width: 0;
		max-height: var(--cap);
	}
	.pane:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: -3px; /* raw-ok: the ring sits inside the pane */
	}
	.pane header {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		padding: var(--s-4) var(--s-5);
	}
	.ph {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
	}
	.pane h3 {
		margin: 0;
		font-size: var(--t-lg);
		line-height: var(--lh-snug);
	}
	.pane p {
		margin: 0;
	}
	.kind {
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--ink3);
	}
	.pbody {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding: 0 var(--s-5) var(--s-5);
	}
	.pbody > :global(*) {
		max-width: var(--measure-form);
	}
	/* The buttons keep one place whatever the row: the foot of the pane. */
	.pfoot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		padding: var(--s-3) var(--s-5);
		border-top: 1px solid var(--ln);
		background: var(--sf2);
	}
	.where {
		margin-inline-start: auto;
		font-size: var(--t-sm);
		color: var(--ink3);
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
	}
</style>
