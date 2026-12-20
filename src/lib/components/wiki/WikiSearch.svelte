<script lang="ts">
	// The hub search palette: one native <dialog>, a full-height sheet under 1024px, a centred
	// panel above. Opens from the Search buttons, Ctrl/Cmd+K anywhere, "/" outside a field, or
	// openSearch() from any page. As someone types, destinations and actions are matched here
	// at once (/search.json, built for their roles) and everything else comes from the server's
	// index (/search.json/q). With no signal, or no answer in time, the saved list is searched
	// instead and the palette says "Showing quick results". A question, or a search that found
	// nothing, gets "Ask the hub"'s answer once typing pauses (docs/SEARCH.md "Answer first").
	import { singleKeys } from '#lib/single-keys.svelte.js';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount, tick } from 'svelte';
	import { softSwap } from '#lib/motion.js';
	import Icon from '../Icon.svelte';
	import Skeleton from '../ui/Skeleton.svelte';
	import { keyContext, shortcutFor } from '#lib/shortcuts.js';
	import { viewGroups, type ViewGroup, type ViewHit } from '#lib/search/view.js';
	import Results from '../search/Results.svelte';
	import { landing } from '../search/landing.js';
	import { moveRow } from '../search/keys.js';
	import AnswerCard from '../search/AnswerCard.svelte';
	import VoiceButton from '../search/VoiceButton.svelte';
	import { churchClock } from '#lib/service-status.js';
	import { sem } from '#lib/semantics.js';
	import TryNext from '../search/TryNext.svelte';
	import { isQuestion } from '#lib/search/question.js';
	import { createSearchLog, createServerSearch } from '../search/query.svelte.js';
	import {
		pageTitle,
		pushRecent,
		resultsFor,
		startGroups,
		suggestionsFor,
		withoutCurrentLook,
		type LookNow,
		type Recent
	} from '#lib/search/palette.js';
	import { setTheme } from '#lib/theme.js';
	import { setTextSize } from '#lib/text-size.js';
	import { toast } from '#lib/toast.svelte.js';
	import { recall, recentAsked } from '../search/ask-cache.js';
	import {
		closeSearch,
		loadEntries,
		openSearch,
		rememberQuery,
		searchState
	} from './search-state.svelte.js';

	let dialog = $state<HTMLDialogElement>();
	let input = $state<HTMLInputElement>();
	let results = $state<HTMLElement>();
	let online = $state(true);

	const query = $derived(searchState.query.trim());
	// The look now (read when the palette opens), so "Switch to dark" hides while dark.
	let look = $state<LookNow>({ dark: false, large: false, compact: false });
	const items = $derived(withoutCurrentLook(searchState.index?.items ?? [], look));
	const today = $derived(searchState.index?.today ?? new Date().toISOString().slice(0, 10));
	const server = createServerSearch();
	const log = createSearchLog();
	const offline = $derived(searchState.offline || !online);
	$effect(() => {
		server.ask(searchState.open && !offline ? query : '');
	});
	// The server's answer for what is typed (or the last one, while the next is on its way).
	const live = $derived(offline || server.state.failed ? null : server.state.result);
	const quick = $derived(!!query && (offline || server.state.failed));
	const local = $derived(query && searchState.index ? resultsFor(items, query, today) : []);
	const groups = $derived<ViewGroup[]>(
		query ? viewGroups(quick ? null : (live?.groups ?? []), local, query) : []
	);
	// Before typing: what is likely needed now (docs/SEARCH.md "Suggestions before typing"),
	// from this person's own list, so nothing is offered that they may not open. The church's
	// date is read here, so a saved copy from yesterday never says "For today".
	let clockDay = $state('');
	const suggest = $derived(suggestionsFor(items, searchState.index?.now, clockDay));
	const suggestGroup = $derived<ViewGroup[]>(
		suggest.hits.length
			? viewGroups(null, [{ kind: 'action', hits: suggest.hits }], '').map((g) => ({
					...g,
					label: suggest.label
				}))
			: []
	);
	const suggested = $derived(new Set(suggest.hits.map((h) => h.key)));
	const start = $derived<ViewGroup[]>(
		viewGroups(
			null,
			startGroups(items)
				.map((g) => ({ ...g, hits: g.hits.filter((h) => !suggested.has(h.key)) }))
				.filter((g) => g.hits.length),
			''
		)
	);

	// ---- Speak a search: off unless an admin switched it on (the list says) ----
	let voice = $state<VoiceButton>();
	let listening = $state(false);
	let voiceProblem = $state('');
	const voiceOn = $derived(!!searchState.index?.voice);
	function heard(text: string) {
		searchState.query = text;
	}
	function ask(q: string) {
		searchState.query = q;
		input?.focus();
	}
	const waiting = $derived(!!query && !quick && server.state.busy && !live);
	const total = $derived(groups.reduce((n, g) => n + g.hits.length, 0));
	const nothing = $derived(
		!!query && !waiting && !server.state.busy && !total && !live?.structured && !live?.answer
	);
	// Only once the server has answered for exactly these words, so a half-typed word is never
	// asked; the card itself waits for a pause too.
	const answerable = $derived(
		!quick && !!live?.ask && live.q === query && !server.state.busy && !live.structured
	);
	// An answer asked for by hand: the "Ask the hub" row under the results (only drawn while
	// answers are switched on), or a kept answer opened again from "Recent answers".
	let forced = $state('');
	let recalled = $state('');
	const showAnswer = $derived(
		(answerable && (nothing || isQuestion(query) || forced === query)) ||
			(!!query && recalled === query)
	);
	// "Recent answers": the questions this device kept an answer for. Same gates as keeping
	// one: a signed-in person, never a shared computer (sw/answers.ts).
	let recentAns = $state<{ q: string; at: string }[]>([]);
	const savedDay = (iso: string) => new Date(iso).toLocaleDateString('en-US', { weekday: 'short' });
	async function openAnswer(q: string) {
		if (await recall(q)) recalled = q;
		ask(q);
	}
	function askTheHub() {
		forced = query;
		results?.scrollTo({ top: 0 });
		input?.focus();
	}
	const ANSWER_PAUSE_MS = 700;

	// ---- Recent pages: this browser only, per person, never on a shared computer ----
	const RECENT_KEY = 'cv-search-recent';
	let recent = $state<Recent[]>([]);
	const recentOwner = $derived((page.data as { user?: { id?: string } }).user?.id ?? '');
	const sharedComputer = $derived(!!(page.data as { shared?: boolean }).shared);

	function readRecent(): Recent[] {
		try {
			const raw = JSON.parse(localStorage.getItem(RECENT_KEY) ?? 'null');
			if (raw && raw.owner === recentOwner && Array.isArray(raw.list)) return raw.list;
		} catch {
			// Storage blocked or spoiled: no recent pages.
		}
		return [];
	}

	afterNavigate(() => {
		// A link inside the palette was followed: the page changes, so the palette goes.
		if (searchState.open) closeSearch();
		void keepRecent();
	});
	// The palette arrives just after the page (AppShell), so the page it finds is one too.
	onMount(() => void keepRecent());

	async function keepRecent() {
		if (sharedComputer || !recentOwner) return;
		await tick();
		const next = pushRecent(readRecent(), {
			href: page.url.pathname + page.url.search,
			title: pageTitle(document.title)
		});
		recent = next;
		try {
			localStorage.setItem(RECENT_KEY, JSON.stringify({ owner: recentOwner, list: next }));
		} catch {
			// Fine: recent pages are a nicety.
		}
	}

	// ---- What was searched, counts only: a miss after a pause, a find when it is over ----
	$effect(() => {
		const q = query;
		if (q.length < 3 || !nothing || offline) return;
		const t = setTimeout(() => log.miss(q), 1500);
		return () => clearTimeout(t);
	});
	const settle = (opened?: ViewHit | null) => {
		if (live && live.q === query && (live.total || live.answer || live.structured))
			log.found(query, opened?.uid || undefined);
	};

	// The sheet follows the part of the screen the keyboard leaves, so results stay in view.
	let viewHeight = $state(0);
	$effect(() => {
		const vv = window.visualViewport;
		if (!vv || !searchState.open) return;
		const size = () => (viewHeight = Math.round(vv.height));
		size();
		vv.addEventListener('resize', size);
		return () => vv.removeEventListener('resize', size);
	});

	$effect(() => {
		if (!dialog) return;
		if (searchState.open && !dialog.open) {
			look = lookNow();
			clockDay = churchClock(new Date()).date;
			dialog.showModal();
			online = navigator.onLine;
			recent = sharedComputer ? [] : readRecent();
			recentAns = [];
			if (!sharedComputer && recentOwner) void recentAsked(3).then((list) => (recentAns = list));
			void loadEntries();
			input?.focus();
			input?.select();
		}
		if (!searchState.open && dialog.open) dialog.close();
	});

	function closed() {
		settle();
		searchState.open = false;
		const o = searchState.opener;
		searchState.opener = null;
		if (o && o.isConnected) return o.focus();
		// Opened with Ctrl+K from nowhere in particular: land on the visible Search button rather
		// than the page top, so a keyboard user is still near the controls.
		if (document.activeElement && document.activeElement !== document.body) return;
		const shown = [...document.querySelectorAll<HTMLElement>('[data-search-opener]')].find(
			(el) => el.offsetParent !== null
		);
		shown?.focus();
	}

	// The shortcut registry (src/lib/shortcuts.ts) decides what a key press means.
	function onWindowKey(e: KeyboardEvent) {
		if (shortcutFor(e, keyContext(e, singleKeys.on)) !== 'search') return;
		e.preventDefault();
		if (e.key === '/') {
			if (!searchState.open) openSearch();
		} else if (searchState.open) closeSearch();
		else openSearch();
	}

	const links = () => Array.from(results?.querySelectorAll<HTMLAnchorElement>('a.row') ?? []);

	function onInputKey(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			// A search field clears itself on the first Esc and swallows the key; Esc should close,
			// or first stop listening.
			e.preventDefault();
			if (listening) voice?.stop();
			else closeSearch();
		} else if (e.key === 'ArrowDown') {
			e.preventDefault();
			links()[0]?.focus();
		} else if (e.key === 'Enter') {
			const first = links()[0];
			if (first) {
				e.preventDefault();
				first.click();
			}
		}
	}

	function onResultsKey(e: KeyboardEvent) {
		moveRow(e, links(), () => input?.focus());
	}

	function lookNow(): LookNow {
		const root = document.documentElement;
		const theme = root.getAttribute('data-theme');
		return {
			dark: theme ? theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches,
			large: root.getAttribute('data-text') === 'large',
			compact: root.getAttribute('data-text') === 'compact'
		};
	}

	// A `run` action (appearance, text size) happens here, at once, and says so.
	function choose(e: MouseEvent, h: ViewHit | null) {
		if (h?.run) {
			e.preventDefault();
			if (h.run === 'theme-dark' || h.run === 'theme-light')
				softSwap(() => setTheme(h.run === 'theme-dark' ? 'dark' : 'light'));
			else
				softSwap(() =>
					setTextSize(
						h.run === 'text-large' ? 'large' : h.run === 'text-compact' ? 'compact' : 'standard'
					)
				);
			toast.show({ message: `${h.title}: done.`, tone: 'ok' });
		}
		settle(h);
		// The way back: a guide's "Back to search" reopens these words.
		if (!h?.run) rememberQuery(query);
		if (!h?.run) landing.expect();
		closeSearch();
	}

	const allHref = (kind?: string) =>
		`/search?q=${encodeURIComponent(query)}${kind && kind !== 'wrong' ? `&kind=${kind}` : ''}`;
</script>

<svelte:window
	onkeydown={onWindowKey}
	ononline={() => (online = true)}
	onoffline={() => (online = false)}
/>

<dialog
	bind:this={dialog}
	class="search"
	aria-label="Search the hub"
	style:--view={viewHeight ? `${viewHeight}px` : undefined}
	onclose={closed}
	onclick={(e) => {
		if (e.target === dialog) closeSearch();
	}}
>
	<div class="in">
		<div class="bar">
			<div class="field">
				<label class="f-in">
					<span class="visually-hidden">Search the hub</span>
					<Icon name="search" size={24} />
					<input
						bind:this={input}
						bind:value={searchState.query}
						type="search"
						enterkeyhint="search"
						autocomplete="off"
						autocapitalize="off"
						spellcheck="false"
						placeholder="Try: no sound, Dec 24, checklist"
						onkeydown={onInputKey}
					/>
				</label>
				<VoiceButton
					bind:this={voice}
					bind:listening
					bind:problem={voiceProblem}
					on={voiceOn}
					onwords={heard}
				/>
			</div>
			<button type="button" class="close" onclick={() => closeSearch()}>Close</button>
		</div>

		{#if quick || (offline && searchState.index)}
			<p class="offline" role="status">
				<Icon name="info" size={20} />
				<span>
					Showing quick results. {offline
						? 'There is no signal, so this is the copy saved on this phone.'
						: 'The full search did not answer.'}
				</span>
			</p>
		{/if}
		{#if voiceProblem && !listening}
			<p class="said" role="status">{voiceProblem}</p>
		{/if}
		{#if live?.corrected && query}
			<p class="said" role="status">Showing results for "{live.corrected}"</p>
		{:else if live?.partial && query}
			<p class="said" role="status">Nothing has every word. These have some of them.</p>
		{/if}

		<div class="results" bind:this={results} onkeydown={onResultsKey} role="presentation">
			<p class="visually-hidden" aria-live="polite">
				{#if query && !waiting}{total} {total === 1 ? 'result' : 'results'}{/if}
			</p>

			{#if searchState.status === 'failed' && !live && (!query || quick)}
				<div class="note">
					<p class="n-title">Search could not load</p>
					<p>
						{offline
							? 'There is no signal and nothing is saved on this phone yet.'
							: 'Check your connection and try again.'}
					</p>
					<button type="button" class="again" onclick={() => loadEntries(true)}>Try again</button>
				</div>
			{:else if !query}
				<Results groups={suggestGroup} onchoose={choose} stagger />
				{#if suggest.asks.length}
					<section aria-labelledby="s-asks" class="asks">
						<h2 id="s-asks" class="group">{sem('find-ask').label}</h2>
						<ul class="ask-list">
							{#each suggest.asks as a (a)}
								<li>
									<button type="button" class="ask" onclick={() => ask(a)}>
										<Icon name={sem('find-ask').icon} size={16} stroke={2.2} />{a}
									</button>
								</li>
							{/each}
						</ul>
					</section>
				{/if}
				{#if recentAns.length}
					<section aria-labelledby="s-answers">
						<h2 id="s-answers" class="group">Recent answers</h2>
						<ul class="list">
							{#each recentAns as a (a.q)}
								<li>
									<button type="button" class="row" onclick={() => openAnswer(a.q)}>
										<span class="r-icon" aria-hidden="true">
											<Icon name={sem('answer').icon} size={20} />
										</span>
										<span class="r-title">{a.q}</span>
										<span class="r-when">Saved {savedDay(a.at)}</span>
									</button>
								</li>
							{/each}
						</ul>
					</section>
				{/if}
				{#if recent.length}
					<section aria-labelledby="s-recent">
						<h2 id="s-recent" class="group">Recent pages</h2>
						<ul class="list">
							{#each recent as r (r.href)}
								<li>
									<a class="row" href={r.href} onclick={() => closeSearch()}>
										<span class="r-icon" aria-hidden="true"><Icon name="clock" size={20} /></span>
										<span class="r-title">{r.title}</span>
									</a>
								</li>
							{/each}
						</ul>
					</section>
				{/if}
				{#if searchState.status === 'loading' && !start.length}
					<Skeleton variant="rows" lines={5} delay={0} label="Loading" />
				{:else}
					<Results groups={start} onchoose={choose} stagger />
					{#if !start.length && !recent.length && searchState.status === 'ready'}
						<p class="note-plain">Type a word or two. Everything is searched as you type.</p>
					{/if}
				{/if}
			{:else if nothing}
				{#if showAnswer}
					<AnswerCard q={query} auto delay={ANSWER_PAUSE_MS} compact onfollow={() => settle()} />
				{/if}
				<div class="note">
					<p class="n-title">No page matches "{query}"</p>
					<p>Try fewer words, or a different word for the same thing. Or try one of these.</p>
				</div>
				<TryNext onfollow={() => settle()} />
			{:else}
				{#if waiting && !total}<p class="note-plain">Searching...</p>{/if}
				{#if showAnswer && !live?.symptom}
					<AnswerCard
						q={query}
						auto
						delay={ANSWER_PAUSE_MS}
						compact
						results
						onfollow={() => settle()}
					/>
				{/if}
				<Results
					{groups}
					stagger
					answer={live?.answer}
					structured={live?.structured}
					onchoose={choose}
					onmore={quick ? undefined : allHref}
				>
					{#snippet lead()}
						{#if showAnswer && live?.symptom}
							<AnswerCard
								q={query}
								auto
								delay={ANSWER_PAUSE_MS}
								compact
								results
								onfollow={() => settle()}
							/>
						{/if}
					{/snippet}
				</Results>
				{#if answerable && !showAnswer}
					<!-- Asking is a visible second choice under the results, never automatic here. -->
					<button type="button" class="row all hub" onclick={askTheHub}>
						<Icon name={sem('answer').icon} size={20} />
						<span class="hub-w">Ask the hub: {query}</span>
					</button>
				{/if}
				{#if !quick}
					<a class="row all" href={allHref()} onclick={(e) => choose(e, null)}>
						<Icon name="search" size={20} />See all results and filters
					</a>
				{/if}
			{/if}
		</div>

		<p class="keys">
			<!-- Key caps, then the word (2026-12-05 polish, after command palettes in the UI library). -->
			<span class="k"><kbd>↑</kbd><kbd>↓</kbd> to move</span>
			<span class="k"><kbd>Tab</kbd> between groups</span>
			<span class="k"><kbd>Enter</kbd> to open</span>
			<span class="k"><kbd>Esc</kbd> to close</span>
		</p>
	</div>
</dialog>

<style>
	.search {
		width: 100%;
		max-width: 100%;
		height: var(--view, 100dvh);
		max-height: var(--view, 100dvh);
		margin: 0;
		padding: 0;
		border: 0;
		background: var(--sf);
		color: var(--ink);
		opacity: 1;
		transform: none;
		transition:
			opacity var(--dur-2) var(--ease-out),
			transform var(--dur-3) var(--ease-out),
			display var(--dur-3) allow-discrete,
			overlay var(--dur-3) allow-discrete;
	}
	.search:not([open]) {
		opacity: 0;
		transform: translateY(8px);
	}
	@starting-style {
		.search[open] {
			opacity: 0;
			transform: translateY(8px);
		}
	}
	.search::backdrop {
		background: var(--scrim);
		transition:
			opacity var(--dur-2) var(--ease-out),
			display var(--dur-3) allow-discrete,
			overlay var(--dur-3) allow-discrete;
	}
	.search:not([open])::backdrop {
		opacity: 0;
	}
	@starting-style {
		.search[open]::backdrop {
			opacity: 0;
		}
	}
	.in {
		height: 100%;
		display: flex;
		flex-direction: column;
		min-height: 0;
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		padding: var(--s-3) var(--s-3) var(--s-3) var(--s-4);
		border-bottom: 1px solid var(--ln);
	}
	.field {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		height: var(--btn-h-lg);
		padding: 0 var(--s-4);
		border-radius: var(--r-pill);
		background: var(--sf2);
		box-shadow: var(--ring-2);
		color: var(--ink2);
	}
	.field:focus-within {
		box-shadow: inset 0 0 0 var(--ring-w-3) var(--sky);
	}
	input {
		flex: 1;
		min-width: 0;
		height: 100%;
		border: 0;
		outline: none;
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-md);
	}
	.f-in {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		height: 100%;
	}
	.field:has(:global(.voice)) {
		padding-right: var(--s-1);
	}
	.asks {
		display: flex;
		flex-direction: column;
	}
	.ask-list {
		list-style: none;
		margin: 0;
		padding: var(--s-1) var(--s-3) var(--s-2);
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.ask {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: var(--s-1) var(--s-4);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--sf2);
		box-shadow: var(--ring-firm);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-align: left;
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	.ask :global(svg) {
		flex: none;
		color: var(--ink2);
	}
	.ask:hover {
		background: var(--accbg);
	}
	.ask:active {
		transform: scale(0.98);
	}
	@media (pointer: coarse) {
		.ask {
			min-height: 44px;
		}
	}
	input::placeholder {
		color: var(--ink3);
	}
	input::-webkit-search-cancel-button {
		display: none;
	}
	.close {
		flex-shrink: 0;
		min-height: var(--btn-h);
		padding: 0 var(--s-5);
		border: 0;
		border-radius: var(--r-pill);
		background: transparent;
		color: var(--acc);
		font: inherit;
		font-weight: var(--w-bold);
		cursor: pointer;
		box-shadow: var(--ring-2);
	}
	.results {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: var(--s-2) var(--s-3) var(--s-4);
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.results > :global(*) {
		flex-shrink: 0;
	}
	.group {
		padding: var(--s-3) var(--s-3) var(--s-1);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: 56px;
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		color: var(--ink);
		text-decoration: none;
		transition: background-color var(--dur-1) var(--press);
	}
	.row:hover,
	.row:focus-visible {
		background: var(--sf2);
	}
	.row:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: -3px;
	}
	/* A row that does something here (a kept answer, "Ask the hub") is a button. */
	button.row {
		width: 100%;
		border: 0;
		background: transparent;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.r-when {
		flex: none;
		margin-left: auto;
		font-size: var(--t-xs);
		color: var(--ink2);
		white-space: nowrap;
	}
	.hub {
		min-width: 0;
	}
	.hub-w {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.all {
		justify-content: center;
		color: var(--acc);
		font-weight: var(--w-bold);
		box-shadow: var(--ring-2);
	}
	.r-icon {
		flex-shrink: 0;
		display: grid;
		place-items: center;
		width: 2.25rem;
		height: 2.25rem;
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink2);
	}
	.said {
		margin: 0;
		padding: var(--s-2) var(--s-5);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.offline {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		padding: var(--s-3) var(--s-5);
		background: var(--warnbg);
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.r-title {
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	.note {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-2);
		padding: var(--s-5) var(--s-4);
		color: var(--ink2);
	}
	.n-title {
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.note-plain {
		padding: var(--s-5) var(--s-4);
		color: var(--ink2);
	}
	.again {
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h);
		margin-top: var(--s-2);
		padding: 0 var(--s-5);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--accbg);
		color: var(--acc);
		font: inherit;
		font-weight: var(--w-bold);
		text-decoration: none;
		cursor: pointer;
	}
	.keys {
		display: none;
	}
	@media (min-width: 1024px) {
		.search {
			width: min(760px, 90vw);
			/* As tall as what it holds: "auto" would stretch between the insets. */
			height: fit-content;
			max-height: min(82dvh, 760px);
			margin: 7vh auto auto;
			border-radius: var(--r-lg);
			box-shadow: var(--e-3);
			overflow: hidden;
			/* The panel opens with a short scale and blur-in from just above its place; it leaves
			   faster, with no blur (DESIGN.md "Menus and the palette open"). */
			transform-origin: 50% 0;
			filter: blur(0);
			transition:
				opacity var(--dur-2) var(--ease-out),
				transform var(--dur-2) var(--ease-out),
				filter var(--dur-2) var(--ease-out),
				display var(--dur-2) allow-discrete,
				overlay var(--dur-2) allow-discrete;
		}
		.search:not([open]) {
			transform: scale(0.98);
			transition-duration: var(--dur-1);
			transition-timing-function: var(--ease-exit);
		}
		@starting-style {
			.search[open] {
				opacity: 0;
				transform: translateY(-6px) scale(0.96);
				filter: blur(6px);
			}
		}
		.in {
			max-height: min(82dvh, 760px);
		}
		.keys {
			display: flex;
			flex-wrap: wrap;
			gap: var(--s-1) var(--s-4);
			margin: 0;
			padding: var(--s-3) var(--s-5);
			border-top: 1px solid var(--ln);
			background: var(--sf2);
			font-size: var(--t-xs);
			color: var(--ink2);
		}
		.k {
			display: inline-flex;
			align-items: center;
			gap: var(--s-1);
		}
		kbd {
			display: inline-grid;
			place-items: center;
			min-width: var(--s-5);
			padding: 0 var(--s-1);
			border: 1px solid var(--ln); /* raw-ok: hairline */
			border-bottom-width: 2px; /* raw-ok: key cap edge */
			border-radius: var(--r-xs);
			background: var(--sf);
			color: var(--ink);
			font: inherit;
			font-weight: var(--w-semi);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.search,
		.search::backdrop,
		.ask {
			transition: none;
		}
	}
</style>
