<script lang="ts">
	// The guide search palette: one native <dialog>, full screen on phones, a centred panel
	// from 640px. Opens from the Search buttons, Ctrl/Cmd+K anywhere, "/" outside a field, or
	// openSearch() from any page. Results update on every keystroke from a list fetched once.
	import { afterNavigate } from '$app/navigation';
	import Icon from '../Icon.svelte';
	import { PROBLEM_FORM_URL } from '#lib/team.js';
	import { areaLabel } from '#lib/wiki/types.js';
	import { searchWiki } from '#lib/wiki/search.js';
	import { markSegments } from '#lib/wiki/reader.js';
	import type { SearchHit } from '#lib/wiki/types.js';
	import { closeSearch, loadEntries, openSearch, searchState } from './search-state.svelte.js';

	let dialog = $state<HTMLDialogElement>();
	let input = $state<HTMLInputElement>();
	let results = $state<HTMLElement>();

	const query = $derived(searchState.query.trim());
	const hits = $derived<SearchHit[]>(
		query && searchState.status !== 'failed' ? searchWiki(searchState.entries, query, 12) : []
	);
	const fix = $derived(hits.filter((h) => h.area === 'troubleshooting'));
	const guides = $derived(hits.filter((h) => h.area !== 'troubleshooting'));

	// With nothing typed: the troubleshooting pages, once each.
	const common = $derived.by<SearchHit[]>(() => {
		const seen = new Set<string>();
		const out: SearchHit[] = [];
		for (const e of searchState.entries) {
			if (e.area !== 'troubleshooting' || e.heading || seen.has(e.slug)) continue;
			// The section's own front page is not a fix.
			if (searchState.entries.some((o) => o.slug.startsWith(e.slug + '/'))) continue;
			seen.add(e.slug);
			out.push({
				slug: e.slug,
				anchor: null,
				title: e.title,
				heading: null,
				area: e.area,
				snippet: e.text.slice(0, 140),
				marks: [],
				score: 0
			});
		}
		return out.slice(0, 8);
	});

	$effect(() => {
		if (!dialog) return;
		if (searchState.open && !dialog.open) {
			dialog.showModal();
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
		if (o && o.isConnected) o.focus();
	}

	// A link inside the palette was followed: the page changes, so the palette goes.
	afterNavigate(() => {
		if (searchState.open) closeSearch();
	});

	function isTyping(t: EventTarget | null) {
		const el = t as HTMLElement | null;
		if (!el) return false;
		const tag = el.tagName;
		return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
	}

	function onWindowKey(e: KeyboardEvent) {
		if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
			e.preventDefault();
			if (searchState.open) closeSearch();
			else openSearch();
			return;
		}
		if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !searchState.open) {
			if (isTyping(e.target) || (e.target as HTMLElement)?.closest?.('dialog[open]')) return;
			e.preventDefault();
			openSearch();
		}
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

	const href = (h: SearchHit) => `/wiki/${h.slug}${h.anchor ? `#${h.anchor}` : ''}`;
	const total = $derived(query ? hits.length : common.length);
</script>

<svelte:window onkeydown={onWindowKey} />

{#snippet row(h: SearchHit, i: number)}
	<li>
		<a class="row" href={href(h)} onclick={() => closeSearch()}>
			<span class="r-title">{h.heading ?? h.title}</span>
			<span class="r-where">
				{#if h.heading}in {h.title}{:else}{areaLabel(h.area)}{/if}
			</span>
			{#if h.snippet}
				<span class="r-snip">
					{#each markSegments(h.snippet, h.marks) as s, j (j)}{#if s.mark}<mark>
								{s.text}
							</mark>{:else}{s.text}{/if}{/each}
				</span>
			{/if}
		</a>
	</li>
{/snippet}

<dialog
	bind:this={dialog}
	class="search"
	aria-label="Search the guides"
	onclose={closed}
	onclick={(e) => {
		if (e.target === dialog) closeSearch();
	}}
>
	<div class="in">
		<div class="bar">
			<label class="field">
				<span class="visually-hidden">Search the guides</span>
				<Icon name="search" size={24} />
				<input
					bind:this={input}
					bind:value={searchState.query}
					type="search"
					enterkeyhint="search"
					autocomplete="off"
					autocapitalize="off"
					spellcheck="false"
					placeholder="What's happening? Try: no sound"
					onkeydown={onInputKey}
				/>
			</label>
			<button type="button" class="close" onclick={() => closeSearch()}>Close</button>
		</div>

		<div class="results" bind:this={results} onkeydown={onResultsKey} role="presentation">
			<p class="visually-hidden" aria-live="polite">
				{#if query && searchState.status === 'ready'}{total}
					{total === 1 ? 'result' : 'results'}{/if}
			</p>

			{#if searchState.status === 'failed'}
				<div class="note">
					<p class="n-title">The guides could not load</p>
					<p>Check your connection and try again.</p>
					<button type="button" class="again" onclick={() => loadEntries(true)}>Try again</button>
				</div>
			{:else if !query}
				{#if searchState.status === 'loading' && !common.length}
					<p class="note-plain">Loading the guides...</p>
				{:else if common.length}
					<section aria-labelledby="s-common">
						<h2 id="s-common" class="group">Common fixes</h2>
						<ul class="list">
							{#each common as h, i (h.slug)}{@render row(h, i)}{/each}
						</ul>
					</section>
				{:else if searchState.status === 'ready'}
					<p class="note-plain">Type a word or two. The guides are searched as you type.</p>
				{/if}
			{:else if hits.length === 0}
				{#if searchState.status === 'loading'}
					<p class="note-plain">Searching...</p>
				{:else}
					<div class="note">
						<p class="n-title">Nothing found for "{query}"</p>
						<p>Try fewer words.</p>
						<a class="again" href={PROBLEM_FORM_URL} target="_blank" rel="noopener">
							Tell the coordinators what is missing
						</a>
					</div>
				{/if}
			{:else}
				{#if fix.length}
					<section aria-labelledby="s-fix">
						<h2 id="s-fix" class="group">Fix it now</h2>
						<ul class="list">
							{#each fix as h, i (h.slug + (h.anchor ?? ''))}{@render row(h, i)}{/each}
						</ul>
					</section>
				{/if}
				{#if guides.length}
					<section aria-labelledby="s-guides">
						<h2 id="s-guides" class="group">Guides</h2>
						<ul class="list">
							{#each guides as h, i (h.slug + (h.anchor ?? ''))}{@render row(h, i)}{/each}
						</ul>
					</section>
				{/if}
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
		height: 56px;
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
		flex-direction: column;
		gap: 2px;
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
	.r-title {
		font-weight: 700;
		line-height: 1.3;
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
