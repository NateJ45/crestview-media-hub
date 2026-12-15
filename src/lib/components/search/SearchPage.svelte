<script lang="ts">
	// The full results page: the search box, filter chips for kind, room, job and status (each
	// with how many), the groups side by side. A question (or a search that found nothing) gets
	// "Ask the hub"'s answer at the top, below a help card for a symptom, and nothing found
	// always offers somewhere to go next (docs/SEARCH.md "Answer first"). Under 640px (wave
	// 2.8) there is ONE chip row: the kinds with their counts, ending in "Filters", which opens
	// a sheet with Job, Room and Status; the keyboard's own search key replaces the button.
	import { goto } from '$app/navigation';
	import { filterChips, hasChatFilters, parseFilters, withoutFilter } from '#lib/chat-hub.js';
	import type { Filters, QueryResponse } from '#lib/search/kinds.js';
	import { groupLabel, JOB_LABEL, STATUS_LABEL, viewGroups } from '#lib/search/view.js';
	import type { UnitKind } from '#lib/search/kinds.js';
	import Chip from '../ui/Chip.svelte';
	import ChipRow from '../ui/ChipRow.svelte';
	import Button from '../ui/Button.svelte';
	import EmptyState from '../ui/EmptyState.svelte';
	import Field from '../ui/Field.svelte';
	import PageHeader from '../ui/PageHeader.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import { rememberQuery } from '../wiki/search-state.svelte.js';
	import AnswerCard from './AnswerCard.svelte';
	import TryNext from './TryNext.svelte';
	import VoiceButton from './VoiceButton.svelte';
	import { isQuestion } from '#lib/search/question.js';
	import Results from './Results.svelte';
	import FacetRail from './FacetRail.svelte';
	import { linkMenu } from '../ui/context-menu.svelte.js';
	import type { ViewHit } from '#lib/search/view.js';
	import { sem } from '#lib/semantics.js';
	import { moveRow } from './keys.js';
	import { landing } from './landing.js';
	import { createSearchLog } from './query.svelte.js';

	type Facet = { value: string; n: number };
	let {
		data
	}: {
		data: {
			q: string;
			filters: Required<Filters>;
			result: QueryResponse | null;
			facets: { kind: Facet[]; room: Facet[]; job: Facet[]; status: Facet[] } | null;
			ask: { on: boolean; canTurnOn: boolean };
			/** "Speak a search" is switched on (Setup, Search). */
			voice?: boolean;
		};
	} = $props();

	let typed = $state('');
	$effect(() => {
		typed = data.q;
	});

	const log = createSearchLog();
	const result = $derived(data.result);
	const groups = $derived(result ? viewGroups(result.groups, [], data.q) : []);
	const nothing = $derived(!!result && !groups.length && !result.answer && !result.structured);
	// Chat filters typed in the box (`from:pat in:help-desk has:file`): shown as chips that take
	// themselves off, and they count as filtering (no answer card, no "missed" log).
	const chat = $derived(parseFilters(data.q));
	const chatChips = $derived(filterChips(chat.f));
	const filtered = $derived(Object.values(data.filters).some(Boolean) || hasChatFilters(chat.f));
	$effect(() => {
		if (nothing && data.q.length >= 3 && !filtered) log.miss(data.q);
	});
	// The answer: asked at once for a question or when nothing was found, offered otherwise.
	const answerable = $derived(
		data.ask.on && !!data.q && !!result && !result.structured && !filtered
	);
	const autoAnswer = $derived(answerable && (nothing || isQuestion(data.q)));
	// A help card stays first for someone with something going wrong.
	const answerOnTop = $derived(autoAnswer && !result?.symptom);

	// A few searches to start from on the empty page: symptoms and jobs, never a person.
	const STARTS = ['no sound', 'slides', 'stream', 'camera', "who's on this Sunday"];
	function href(next: Partial<Filters> & { q?: string }) {
		const p = new URLSearchParams();
		const all = { q: data.q, ...data.filters, ...next };
		for (const [k, v] of Object.entries(all)) if (v) p.set(k, v);
		return `/search?${p}`;
	}
	const rows = $derived(
		(
			[
				['kind', 'Kind', (v: string) => groupLabel(v as UnitKind)],
				['job', 'Job', (v: string) => JOB_LABEL[v] ?? v],
				['room', 'Room', (v: string) => v],
				['status', 'Status', (v: string) => STATUS_LABEL[v] ?? v]
			] as const
		)
			.map(([key, label, words]) => ({
				key,
				label,
				options: (data.facets?.[key] ?? []).map((f) => ({
					value: f.value,
					text: words(f.value),
					n: f.n
				}))
			}))
			// A filter with one choice filters nothing.
			.filter((r) => r.options.length > 1 || data.filters[r.key])
	);

	// Phones: the kinds keep the one chip row; the other filters wait in a sheet.
	const kindRow = $derived(rows.find((r) => r.key === 'kind'));
	const moreRows = $derived(rows.filter((r) => r.key !== 'kind'));
	const moreOn = $derived(moreRows.filter((r) => data.filters[r.key]).length);
	let filtersOpen = $state(false);

	// The rail from 1024px: the kinds as plain links, the chosen one marked; the other filters
	// wait behind one "Filters" button (the same sheet as a phone), never a second list.
	const railRows = $derived(
		rows
			.filter((r) => r.key === 'kind')
			.map((r) => ({
				key: r.key,
				label: r.label,
				all: href({ [r.key]: '' }),
				chosen: data.filters[r.key] ?? '',
				options: r.options.map((o) => ({
					...o,
					href: href({ [r.key]: o.value }),
					icon: r.key === 'kind' ? sem(`find-${o.value}`).icon : undefined
				}))
			}))
	);
	const anyFilter = $derived(Object.values(data.filters).some(Boolean));
	// With every kind showing, each group shows its best few and says how many more there are:
	// "See all" narrows to that kind. One kind chosen shows all of it.
	const perGroup = $derived(data.filters.kind ? undefined : 4);
	const total = $derived(result?.total ?? 0);

	/** A result's own menu: open, new tab, copy link, then "Show only <kind>". */
	function rowmenu(h: ViewHit, kind: string, label: string) {
		if (/^https?:/.test(h.href)) return null;
		return linkMenu(
			h.title,
			h.href,
			!data.filters.kind && kind !== 'wrong'
				? [{ label: `Show only ${label.toLowerCase()}`, icon: 'list', href: href({ kind }) }]
				: []
		);
	}

	function onSubmit(e: SubmitEvent) {
		e.preventDefault();
		void goto(`/search?q=${encodeURIComponent(typed.trim())}`);
	}

	// Speak a search: the words fill the box as they come, and search once the browser is done.
	let voiceProblem = $state('');
	function heard(text: string, done: boolean) {
		typed = text;
		if (done && text) void goto(`/search?q=${encodeURIComponent(text)}`);
	}

	let list = $state<HTMLElement>();
	function onKey(e: KeyboardEvent) {
		moveRow(e, Array.from(list?.querySelectorAll<HTMLElement>('a.row') ?? []), () =>
			document.getElementById('search-q')?.focus()
		);
	}

	// Down arrow in the search field goes to the first result, as in the Ctrl K search.
	function intoResults(e: KeyboardEvent) {
		if (e.key !== 'ArrowDown' || (e.target as HTMLElement).id !== 'search-q') return;
		const first = list?.querySelector<HTMLElement>('a.row');
		if (!first) return;
		e.preventDefault();
		first.focus();
	}

	function choose(_e: MouseEvent, h: { uid: string } | null) {
		landing.expect();
		rememberQuery(data.q);
		log.found(data.q, h?.uid || undefined);
	}
</script>

<div class="page-wrap page-col">
	<PageHeader
		title="Search"
		serif={false}
		sem="searches"
		status={data.q && result && !nothing
			? `${total} ${total === 1 ? 'result' : 'results'}`
			: undefined}
	/>

	<!-- svelte-ignore a11y_no_noninteractive_element_interactions (the key belongs to the search field inside) -->
	<form
		class="find"
		action="/search"
		method="get"
		role="search"
		onsubmit={onSubmit}
		onkeydown={intoResults}
	>
		<Field
			label="Search for"
			id="search-q"
			name="q"
			type="search"
			enterkeyhint="search"
			bind:value={typed}
		/>
		<VoiceButton on={!!data.voice} onwords={heard} bind:problem={voiceProblem} />
		<span class="go"><Button type="submit" icon="search">Search</Button></span>
	</form>
	{#if voiceProblem}<p class="voice-note" role="status">{voiceProblem}</p>{/if}

	{#if chatChips.length}
		<div class="chat-filters">
			<ChipRow label="Chat filters in use">
				{#each chatChips as c (c.token)}
					<Chip
						label={c.label}
						selected
						href={`/search?q=${encodeURIComponent(withoutFilter(data.q, c.token))}`}
						replace
					/>
				{/each}
			</ChipRow>
		</div>
	{/if}

	{#snippet chipsOf(r: (typeof rows)[number], close: boolean)}
		<Chip
			label="All"
			selected={!data.filters[r.key]}
			href={href({ [r.key]: '' })}
			replace
			onclick={close ? () => (filtersOpen = false) : undefined}
		/>
		{#each r.options as o (o.value)}
			<Chip
				label={o.text}
				count={o.n}
				icon={r.key === 'kind' ? sem(`find-${o.value}`).icon : undefined}
				selected={data.filters[r.key] === o.value}
				href={href({ [r.key]: o.value })}
				replace
				onclick={close ? () => (filtersOpen = false) : undefined}
			/>
		{/each}
	{/snippet}

	{#if rows.length}
		<div class="phone-filters">
			<ChipRow label="Narrow the results">
				{#if kindRow}{@render chipsOf(kindRow, false)}{/if}
				{#if moreRows.length}
					<Chip
						label={moreOn ? `Filters, ${moreOn}` : 'Filters'}
						icon="list"
						selected={moreOn > 0}
						onclick={() => (filtersOpen = true)}
					/>
				{/if}
			</ChipRow>
		</div>
		<Sheet bind:open={filtersOpen} title="Filters">
			<div class="sheet-filters">
				{#each moreRows as r (r.key)}
					<section aria-label={r.label}>
						<h3>{r.label}</h3>
						<div class="wrap-chips">{@render chipsOf(r, true)}</div>
					</section>
				{/each}
			</div>
		</Sheet>
	{/if}

	<div class="layout" class:has-rail={rows.length > 0 && !!result}>
		{#if rows.length && result}
			<div class="rail-col">
				{#if railRows.length}
					<FacetRail
						rows={railRows}
						clear={anyFilter ? href({ kind: '', job: '', room: '', status: '' }) : undefined}
					/>
				{/if}
				{#if moreRows.length}
					<Button variant="secondary" icon="list" onclick={() => (filtersOpen = true)}>
						{moreOn ? `Filters, ${moreOn}` : 'Filters'}
					</Button>
				{/if}
			</div>
		{/if}
		<div class="main">
			{#if result?.corrected}
				<p class="said" role="status">Showing results for "{result.corrected}"</p>
			{:else if result?.partial}
				<p class="said" role="status">Nothing has every word. These have some of them.</p>
			{/if}
			{#if result}
				<p class="visually-hidden" aria-live="polite">{result.total} results</p>
			{/if}

			{#if answerOnTop}
				<AnswerCard q={data.q} auto results={!nothing} />
			{/if}

			<div class="out" bind:this={list} onkeydown={onKey} role="presentation">
				{#if !data.q}
					<EmptyState title="Type a word or two" icon="search">
						A symptom, a job or the name of a guide. Or start with one of these.
					</EmptyState>
					<ul class="starts" aria-label="Searches to start with">
						{#each STARTS as s (s)}
							<li><a class="start" href={href({ q: s })}>{s}</a></li>
						{/each}
					</ul>
					<div class="try"><TryNext /></div>
					<p class="tip">
						To search team chat, add from:name, in:room, has:file, has:picture, has:link,
						after:2026-12-01 or before:2026-12-31.
					</p>
				{:else if nothing}
					<EmptyState
						title={chatChips.length ? 'No chat message matches' : `No page matches "${data.q}"`}
						icon="search"
					>
						Try fewer words, or a different word for the same thing. Or try one of these.
					</EmptyState>
					<div class="try"><TryNext /></div>
				{:else if result}
					<Results
						{groups}
						answer={result.answer}
						structured={result.structured}
						columns
						limit={perGroup}
						{rowmenu}
						onchoose={choose}
						onmore={(kind) => (kind === 'wrong' ? href({ kind: 'help' }) : href({ kind }))}
					>
						{#snippet lead()}
							{#if autoAnswer && !answerOnTop}<AnswerCard q={data.q} auto results />{/if}
						{/snippet}
					</Results>
				{/if}
			</div>

			{#if answerable && !autoAnswer}
				<AnswerCard q={data.q} />
			{:else if !data.ask.on && data.ask.canTurnOn && data.q}
				<p class="said">
					Answers from the guides are off. They can be turned on under
					<a href="/admin/switches#search">Switches, Search</a>.
				</p>
			{/if}
		</div>
	</div>
</div>

<style>
	.find {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--s-3);
	}
	.find > :global(:first-child) {
		flex: 1;
		min-width: 12rem;
	}
	.voice-note {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.phone-filters,
	.chat-filters {
		min-width: 0;
	}
	/* Phones: the keyboard's search key sends it, so the button steps aside. */
	.go {
		display: none;
	}
	@media (min-width: 640px) {
		.go {
			display: contents;
		}
	}
	/* From 1024px the filters are the rail beside the results; the chip row is for narrower screens. */
	.layout,
	.main {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
	}
	.rail-col {
		display: none;
	}
	@media (min-width: 1024px) {
		.phone-filters {
			display: none;
		}
		.layout.has-rail {
			display: grid;
			grid-template-columns: 14rem minmax(0, 1fr);
			gap: var(--s-8);
			align-items: start;
		}
		.rail-col {
			display: grid;
			gap: var(--s-3);
			align-content: start;
			align-self: stretch;
		}
		.main {
			max-width: 56rem;
		}
	}
	.sheet-filters {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.sheet-filters h3 {
		margin: 0 0 var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	h3 {
		margin: 0 0 var(--s-2);
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.wrap-chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.said {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.out {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	/* Under the centred empty state, as one centred block of rows. */
	.try {
		align-self: center;
		width: min(100%, 32rem);
		margin-top: var(--s-4);
	}
	.starts {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--s-2);
	}
	.start {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		padding: 0 var(--s-4);
		border: 1px solid var(--ln); /* raw-ok: hairline */
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		text-decoration: none;
		transition:
			background-color var(--dur-1) var(--press),
			border-color var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.start:hover {
			background: var(--accbg);
			border-color: var(--acc);
		}
	}
	.start:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	.tip {
		align-self: center;
		width: min(100%, 32rem);
		margin: var(--s-2) 0 0;
		font-size: var(--t-sm);
		color: var(--ink2);
		text-align: center;
	}
</style>
