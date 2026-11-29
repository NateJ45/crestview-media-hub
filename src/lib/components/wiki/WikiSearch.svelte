<script lang="ts">
	// The hub search palette: one native <dialog>, full screen on phones, a centred panel
	// from 640px. Opens from the Search buttons, Ctrl/Cmd+K anywhere, "/" outside a field, or
	// openSearch() from any page. It searches everything this person may see (guides,
	// checklists, Sundays, people, pages, videos, screens: /search.json, built for their
	// roles) on every keystroke, in the browser, so it keeps working with no signal.
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { tick } from 'svelte';
	import Icon from '../Icon.svelte';
	import { PROBLEM_FORM_URL } from '#lib/team.js';
	import { isTypingTarget, shortcutFor } from '#lib/shortcuts.js';
	import { markSegments } from '#lib/wiki/reader.js';
	import { KIND_LABEL, type SearchKind, type SearchResult } from '#lib/search/types.js';
	import {
		countResults,
		pageTitle,
		pushRecent,
		resultsFor,
		startGroups,
		withoutCurrentLook,
		type Group,
		type LookNow,
		type Recent
	} from '#lib/search/palette.js';
	import { setTheme } from '#lib/theme.js';
	import { setTextSize } from '#lib/text-size.js';
	import { toast } from '#lib/toast.svelte.js';
	import { closeSearch, loadEntries, openSearch, searchState } from './search-state.svelte.js';

	let dialog = $state<HTMLDialogElement>();
	let input = $state<HTMLInputElement>();
	let results = $state<HTMLElement>();
	let online = $state(true);

	const ICON = {
		fix: 'wrench',
		sunday: 'calendar',
		action: 'arrow-right',
		guide: 'book',
		checklist: 'list',
		news: 'mail',
		shoot: 'camera',
		person: 'user',
		video: 'play',
		page: 'home',
		screen: 'slides',
		document: 'list'
	} as const satisfies Record<SearchKind, string>;

	const query = $derived(searchState.query.trim());
	// The look now (read when the palette opens), so "Switch to dark" hides while dark.
	let look = $state<LookNow>({ dark: false, large: false });
	const items = $derived(withoutCurrentLook(searchState.index?.items ?? [], look));
	const today = $derived(searchState.index?.today ?? new Date().toISOString().slice(0, 10));
	const groups = $derived<Group[]>(
		query && searchState.status !== 'failed' ? resultsFor(items, query, today) : []
	);
	const start = $derived<Group[]>(startGroups(items));
	const total = $derived(query ? countResults(groups) : countResults(start));
	const offline = $derived(searchState.offline || !online);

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

	afterNavigate(async () => {
		// A link inside the palette was followed: the page changes, so the palette goes.
		if (searchState.open) closeSearch();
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
	});

	// ---- Searches that found nothing: the words only, once each, after a pause ----
	const sentMisses = new Set<string>();
	$effect(() => {
		const q = query;
		const none = q.length >= 3 && searchState.status === 'ready' && groups.length === 0;
		if (!none || offline || sentMisses.has(q.toLowerCase())) return;
		const t = setTimeout(() => {
			sentMisses.add(q.toLowerCase());
			void fetch('/search.json/miss', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ q })
			}).catch(() => {});
		}, 1500);
		return () => clearTimeout(t);
	});

	$effect(() => {
		if (!dialog) return;
		if (searchState.open && !dialog.open) {
			look = lookNow();
			dialog.showModal();
			online = navigator.onLine;
			recent = sharedComputer ? [] : readRecent();
			void loadEntries();
			input?.focus();
			input?.select();
		}
		if (!searchState.open && dialog.open) dialog.close();
	});

	function closed() {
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
		const id = shortcutFor(e, {
			typing: isTypingTarget(e.target),
			inDialog: Boolean((e.target as HTMLElement)?.closest?.('dialog[open]'))
		});
		if (id !== 'search') return;
		e.preventDefault();
		if (e.key === '/') {
			if (!searchState.open) openSearch();
		} else if (searchState.open) closeSearch();
		else openSearch();
	}

	const links = () => Array.from(results?.querySelectorAll<HTMLAnchorElement>('a.row') ?? []);

	function onInputKey(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			// A search field clears itself on the first Esc and swallows the key; Esc should close.
			e.preventDefault();
			closeSearch();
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
		if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
		e.preventDefault();
		const list = links();
		const i = list.indexOf(document.activeElement as HTMLAnchorElement);
		if (e.key === 'ArrowDown') list[Math.min(i + 1, list.length - 1)]?.focus();
		else if (i <= 0) input?.focus();
		else list[i - 1]?.focus();
	}

	const external = (href: string) => /^https?:/.test(href);

	function lookNow(): LookNow {
		const root = document.documentElement;
		const theme = root.getAttribute('data-theme');
		return {
			dark: theme ? theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches,
			large: root.getAttribute('data-text') === 'large'
		};
	}

	// A `run` action (appearance, text size) happens here, at once, and says so.
	function choose(e: MouseEvent, h: SearchResult) {
		if (h.run) {
			e.preventDefault();
			if (h.run === 'theme-dark' || h.run === 'theme-light')
				setTheme(h.run === 'theme-dark' ? 'dark' : 'light');
			else setTextSize(h.run === 'text-large' ? 'large' : 'standard');
			toast.show({ message: `${h.title}: done.`, tone: 'ok' });
		}
		closeSearch();
	}
</script>

<svelte:window
	onkeydown={onWindowKey}
	ononline={() => (online = true)}
	onoffline={() => (online = false)}
/>

{#snippet row(h: SearchResult)}
	<li>
		<a
			class="row"
			href={h.href}
			onclick={(e) => choose(e, h)}
			target={external(h.href) ? '_blank' : undefined}
			rel={external(h.href) ? 'noopener' : undefined}
		>
			<span class="r-icon k-{h.kind}" aria-hidden="true">
				<Icon name={ICON[h.kind]} size={20} />
			</span>
			<span class="r-body">
				<span class="r-title">
					{h.heading ?? h.title}{#if external(h.href)}<span class="visually-hidden">
							(opens another site)
						</span>{/if}
				</span>
				{#if h.where}<span class="r-where">{h.where}</span>{/if}
				{#if h.snippet}
					<span class="r-snip">
						{#each markSegments(h.snippet, h.marks) as s, j (j)}{#if s.mark}<mark>
									{s.text}
								</mark>{:else}{s.text}{/if}{/each}
					</span>
				{/if}
			</span>
		</a>
	</li>
{/snippet}

{#snippet group(g: Group, id: string)}
	<section aria-labelledby={id}>
		<h2 {id} class="group">{KIND_LABEL[g.kind]}</h2>
		<ul class="list">
			{#each g.hits as h (h.key + (h.heading ?? '') + h.href)}{@render row(h)}{/each}
		</ul>
	</section>
{/snippet}

<dialog
	bind:this={dialog}
	class="search"
	aria-label="Search the hub"
	onclose={closed}
	onclick={(e) => {
		if (e.target === dialog) closeSearch();
	}}
>
	<div class="in">
		<div class="bar">
			<label class="field">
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
			<button type="button" class="close" onclick={() => closeSearch()}>Close</button>
		</div>

		{#if offline && searchState.index}
			<p class="offline" role="status">
				<Icon name="info" size={20} />
				<span>No signal. Searching the copy saved on this phone.</span>
			</p>
		{/if}

		<div class="results" bind:this={results} onkeydown={onResultsKey} role="presentation">
			<p class="visually-hidden" aria-live="polite">
				{#if query && searchState.status === 'ready'}{total}
					{total === 1 ? 'result' : 'results'}{/if}
			</p>

			{#if searchState.status === 'failed'}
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
				{#if recent.length}
					<section aria-labelledby="s-recent">
						<h2 id="s-recent" class="group">Recent pages</h2>
						<ul class="list">
							{#each recent as r (r.href)}
								<li>
									<a class="row" href={r.href} onclick={() => closeSearch()}>
										<span class="r-icon" aria-hidden="true"><Icon name="clock" size={20} /></span>
										<span class="r-body"><span class="r-title">{r.title}</span></span>
									</a>
								</li>
							{/each}
						</ul>
					</section>
				{/if}
				{#if searchState.status === 'loading' && !start.length}
					<p class="note-plain">Loading...</p>
				{:else}
					{#each start as g (g.kind)}{@render group(g, `s-start-${g.kind}`)}{/each}
					{#if !start.length && !recent.length && searchState.status === 'ready'}
						<p class="note-plain">Type a word or two. Everything is searched as you type.</p>
					{/if}
				{/if}
			{:else if groups.length === 0}
				{#if searchState.status === 'loading'}
					<p class="note-plain">Searching...</p>
				{:else}
					<div class="note">
						<p class="n-title">Nothing found for "{query}"</p>
						<p>Try fewer words, or a different word for the same thing.</p>
						<a class="again" href={PROBLEM_FORM_URL} target="_blank" rel="noopener">
							Tell the coordinators what is missing
						</a>
					</div>
				{/if}
			{:else}
				{#each groups as g (g.kind)}{@render group(g, `s-${g.kind}`)}{/each}
			{/if}
		</div>

		<p class="keys">
			<span>Up and down arrows to move, Enter to open, Esc to close</span>
		</p>
	</div>
</dialog>

<style>
	.search {
		width: 100%;
		max-width: 100%;
		height: 100dvh;
		max-height: 100dvh;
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
		box-shadow: inset 0 0 0 2px var(--ln2);
		color: var(--ink2);
	}
	.field:focus-within {
		box-shadow: inset 0 0 0 3px var(--sky);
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
		font-weight: 700;
		cursor: pointer;
		box-shadow: inset 0 0 0 2px var(--ln2);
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
	.group {
		padding: var(--s-3) var(--s-3) var(--s-1);
		font-size: var(--t-sm);
		font-weight: 700;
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
		align-items: flex-start;
		gap: var(--s-3);
		min-height: 60px;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-md);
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
		box-shadow: inset 4px 0 0 var(--sky);
	}
	.r-icon {
		flex-shrink: 0;
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		margin-top: 2px;
		border-radius: var(--r-md);
		background: var(--sf2);
		color: var(--ink2);
	}
	.r-icon.k-fix {
		background: var(--warnbg);
		color: var(--ink);
	}
	.r-icon.k-sunday,
	.r-icon.k-action {
		background: var(--accbg);
		color: var(--acc);
	}
	.r-body {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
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
		font-weight: 600;
	}
	.r-title {
		font-weight: 700;
		line-height: 1.3;
		overflow-wrap: anywhere;
	}
	.r-where {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.r-snip {
		font-size: var(--t-sm);
		line-height: 1.45;
		color: var(--ink2);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	mark {
		background: var(--warnbg);
		color: var(--ink);
		font-weight: 700;
		border-radius: 3px;
		box-shadow: 0 1px 0 var(--warn);
		padding: 0 1px;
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
		font-weight: 700;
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
		font-weight: 700;
		text-decoration: none;
		cursor: pointer;
	}
	.keys {
		display: none;
	}
	@media (min-width: 640px) {
		.search {
			width: 640px;
			height: auto;
			max-height: min(80dvh, 720px);
			margin: 8vh auto auto;
			border-radius: var(--r-lg);
			box-shadow: var(--e-3);
			overflow: hidden;
		}
		.in {
			max-height: min(80dvh, 720px);
		}
		.keys {
			display: block;
			padding: var(--s-3) var(--s-5);
			border-top: 1px solid var(--ln);
			font-size: var(--t-sm);
			color: var(--ink2);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.search,
		.search::backdrop {
			transition: none;
		}
	}
</style>
