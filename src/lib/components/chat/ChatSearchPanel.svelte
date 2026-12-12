<script lang="ts">
	// Search in chat (chat parity package 4): a results panel beside the room (a Sheet on a phone).
	// Chips and typed modifiers are one thing: a chip adds or removes its word in the field, and the
	// field's `from:`, `in:`, `has:file`, `has:link`, `before:`, `after:`, `is:saved` and a trailing
	// `*` turn into chips. The hub reads them as bound values of one fixed predicate and re-checks
	// the person's rooms for every row (GET /my/chat/search). A row jumps to its message and marks
	// the matched words. Nothing typed is stored.
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onDestroy, onMount, untrack } from 'svelte';
	import { chatSearch } from '#lib/chat-search.svelte.js';
	import { parseFilters, withoutFilter } from '#lib/chat-hub.js';
	import IconButton from '../ui/IconButton.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import Icon from '../Icon.svelte';

	let {
		room,
		roomLabel = '',
		onjump,
		onclose
	}: {
		/** The room on screen: the "This room" chip filters to it. */
		room: string;
		roomLabel?: string;
		/** Bring one of this room's messages into view (a hit in another room opens that room). */
		onjump: (id: number) => void;
		onclose: () => void;
	} = $props();

	interface Row {
		id: number;
		title: string;
		note: string;
		href: string;
		date: string;
		snippet: { text: string; marks: [number, number][] };
	}

	const uid = $props.id();
	let rows = $state<Row[]>([]);
	let phase = $state<'idle' | 'busy' | 'done' | 'failed'>('idle');
	let field = $state<HTMLInputElement>();
	let wide = $state(false);
	let open = $state(true);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let seq = 0;

	const parsed = $derived(parseFilters(chatSearch.q));
	const thisRoom = $derived(parsed.f.room === room.toLowerCase());

	onMount(() => {
		const mql = matchMedia('(min-width: 1024px)');
		wide = mql.matches;
		const on = () => (wide = mql.matches);
		mql.addEventListener('change', on);
		queueMicrotask(() => field?.focus());
		return () => mql.removeEventListener('change', on);
	});
	onDestroy(() => clearTimeout(timer));
	$effect(() => {
		if (!open) untrack(onclose);
	});
	$effect(() => {
		void chatSearch.focusTick;
		untrack(() => queueMicrotask(() => field?.focus()));
	});

	async function run() {
		const q = chatSearch.q.trim();
		if (!q) {
			rows = [];
			phase = 'idle';
			return;
		}
		const mine = ++seq;
		phase = 'busy';
		try {
			const res = await fetch(`/my/chat/search?q=${encodeURIComponent(q)}`, {
				headers: { accept: 'application/json' }
			});
			if (mine !== seq) return;
			if (!res.ok) throw new Error('search');
			rows = ((await res.json()) as { hits: Row[] }).hits;
			phase = 'done';
		} catch {
			if (mine === seq) phase = 'failed';
		}
	}
	// Typing waits a moment; a chip searches at once.
	function soon() {
		clearTimeout(timer);
		timer = setTimeout(() => void run(), 250);
	}
	function set(q: string) {
		chatSearch.q = q.replace(/\s+/g, ' ').trimStart();
		clearTimeout(timer);
		void run();
	}
	/** Add a word to the field, or take it away when it is already there. */
	function toggle(token: string, on: boolean) {
		set(on ? withoutFilter(chatSearch.q, token) : `${chatSearch.q.trim()} ${token}`);
	}
	/** Replace the value of one modifier (`from:`, `after:`, `before:`), or drop it when empty. */
	function setValue(key: 'from' | 'after' | 'before', value: string) {
		const old = parsed.f[key];
		let q = old ? withoutFilter(chatSearch.q, `${key}:${old}`) : chatSearch.q;
		const v = value.trim().replace(/^@/, '').replace(/\s+/g, '');
		if (v) q = `${q.trim()} ${key}:${v}`;
		set(q);
	}

	function pick(r: Row) {
		const path = r.href.split('#')[0].split('?')[0];
		if (r.id && path === page.url.pathname) {
			if (!wide) open = false;
			onjump(r.id);
			return;
		}
		open = false;
		void goto(r.href);
	}

	/** The snippet cut at its marks, so the matched words can be drawn as <mark>, never as HTML. */
	function parts(s: Row['snippet']): { t: string; hit: boolean }[] {
		const out: { t: string; hit: boolean }[] = [];
		let at = 0;
		for (const [a, b] of [...s.marks].sort((x, y) => x[0] - y[0])) {
			if (a < at) continue;
			if (a > at) out.push({ t: s.text.slice(at, a), hit: false });
			out.push({ t: s.text.slice(a, b), hit: true });
			at = b;
		}
		if (at < s.text.length) out.push({ t: s.text.slice(at), hit: false });
		return out;
	}
	const when = (d: string) =>
		d
			? new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', {
					month: 'short',
					day: 'numeric',
					year: 'numeric'
				})
			: '';
</script>

{#snippet body()}
	<form
		class="find"
		role="search"
		onsubmit={(e) => {
			e.preventDefault();
			void run();
		}}
	>
		<label class="visually-hidden" for="{uid}-q">Search messages</label>
		<span class="mag" aria-hidden="true"><Icon name="search" size={16} /></span>
		<input
			id="{uid}-q"
			bind:this={field}
			type="search"
			class="q"
			placeholder="Search messages"
			autocomplete="off"
			spellcheck="false"
			value={chatSearch.q}
			oninput={(e) => {
				chatSearch.q = e.currentTarget.value;
				soon();
			}}
		/>
	</form>

	<div class="chips" role="group" aria-label="Filters">
		<button
			type="button"
			class="chip"
			aria-pressed={thisRoom}
			onclick={() =>
				thisRoom
					? set(withoutFilter(chatSearch.q, `in:${parsed.f.room}`))
					: set(
							`${parsed.f.room ? withoutFilter(chatSearch.q, `in:${parsed.f.room}`) : chatSearch.q.trim()} in:${room.toLowerCase()}`
						)}
		>
			In {roomLabel ? `#${roomLabel}` : 'this room'}
		</button>
		<button
			type="button"
			class="chip"
			aria-pressed={parsed.f.hasFile}
			onclick={() => toggle('has:file', parsed.f.hasFile)}
		>
			Has a file
		</button>
		<button
			type="button"
			class="chip"
			aria-pressed={parsed.f.hasLink}
			onclick={() => toggle('has:link', parsed.f.hasLink)}
		>
			Has a link
		</button>
		<button
			type="button"
			class="chip"
			aria-pressed={parsed.f.saved}
			onclick={() => toggle('is:saved', parsed.f.saved)}
		>
			Saved by me
		</button>
	</div>
	<div class="vals">
		<label>
			<span>From</span>
			<input
				type="text"
				placeholder="First name"
				value={parsed.f.from}
				maxlength="30"
				onchange={(e) => setValue('from', e.currentTarget.value)}
			/>
		</label>
		<label>
			<span>After</span>
			<input
				type="date"
				value={parsed.f.after}
				onchange={(e) => setValue('after', e.currentTarget.value)}
			/>
		</label>
		<label>
			<span>Before</span>
			<input
				type="date"
				value={parsed.f.before}
				onchange={(e) => setValue('before', e.currentTarget.value)}
			/>
		</label>
	</div>
	<p class="tip">
		You can type them too: <code>from:sam has:file before:2026-12-24 mic*</code>
	</p>

	<div class="out" aria-live="polite">
		{#if phase === 'busy'}
			<p class="say">Searching…</p>
		{:else if phase === 'failed'}
			<p class="say">That did not work. Try again in a moment.</p>
		{:else if phase === 'done' && !rows.length}
			<p class="say">Nothing found. Try fewer words or take a filter off.</p>
		{:else if phase === 'done'}
			<p class="say">{rows.length} {rows.length === 1 ? 'message' : 'messages'}</p>
		{/if}
	</div>
	{#if rows.length}
		<ul class="rows" aria-label="Search results">
			{#each rows as r (r.id || r.href)}
				<li>
					<button type="button" class="row" onclick={() => pick(r)}>
						<span class="top">
							<span class="who">{r.title}</span>
							<span class="when">{when(r.date)}</span>
						</span>
						<span class="words">
							{#each parts(r.snippet) as p, i (i)}{#if p.hit}<mark>
										{p.t}
									</mark>{:else}{p.t}{/if}{/each}
						</span>
						{#if r.note}<span class="note">{r.note}</span>{/if}
					</button>
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}

{#if wide}
	<aside class="panel" aria-label="Search messages" data-chat-region="search">
		<header class="head">
			<h2>Search</h2>
			<IconButton icon="close" label="Close search" onclick={onclose} />
		</header>
		<div class="inner">{@render body()}</div>
	</aside>
{:else}
	<Sheet bind:open title="Search messages" side="right" size="tall" closeLabel="Close">
		{@render body()}
	</Sheet>
{/if}

<style>
	.panel {
		flex: none;
		display: flex;
		flex-direction: column;
		width: calc(var(--s-16) * 5.75);
		min-height: 0;
		border-inline-start: 1px solid var(--ln); /* raw-ok: a hairline between the room and its search */
		background: var(--sf);
	}
	.head {
		flex: none;
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: var(--s-12);
		padding: var(--s-1) var(--s-2) var(--s-1) var(--s-4);
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline under the heading */
	}
	h2 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-head);
	}
	.inner {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding: var(--s-3);
		display: grid;
		align-content: start;
		gap: var(--s-2);
	}
	.find {
		position: relative;
		display: flex;
		align-items: center;
	}
	.mag {
		position: absolute;
		inset-inline-start: var(--s-3);
		display: inline-flex;
		color: var(--ink2);
		pointer-events: none;
	}
	.q {
		width: 100%;
		min-height: var(--s-10);
		padding: 0 var(--s-3) 0 var(--s-8);
		border: 1px solid var(--ln); /* raw-ok: a hairline round the field */
		border-radius: var(--r-sm);
		background: var(--bg);
		color: inherit;
		font: inherit;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1);
	}
	.chip {
		min-height: var(--s-8);
		padding: 0 var(--s-3);
		border: 1px solid var(--ln); /* raw-ok: a hairline round a chip */
		border-radius: var(--r-pill);
		background: var(--sf);
		color: inherit;
		font: inherit;
		font-size: var(--t-sm);
		cursor: pointer;
	}
	.chip[aria-pressed='true'] {
		border-color: var(--btn);
		background: var(--sf2);
		font-weight: var(--w-semi);
	}
	.chip[aria-pressed='true']::before {
		content: '✓ ';
	}
	.vals {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
		gap: var(--s-2);
	}
	.vals label {
		display: grid;
		gap: var(--s-h);
		font-size: var(--t-xs);
		color: var(--ink2);
	}
	.vals input {
		min-height: var(--s-10);
		padding: 0 var(--s-2);
		border: 1px solid var(--ln); /* raw-ok: a hairline round a field */
		border-radius: var(--r-sm);
		background: var(--bg);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
	}
	.tip,
	.say {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.say {
		font-size: var(--t-sm);
	}
	code {
		font-family: var(--mono, monospace);
		font-size: var(--t-xs);
	}
	.rows {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		display: grid;
		gap: var(--s-h);
		width: 100%;
		padding: var(--s-2) var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.row:hover {
		background: var(--sf2);
	}
	.row:focus-visible,
	.chip:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: the ring sits just outside the control */
	}
	.top {
		display: flex;
		justify-content: space-between;
		gap: var(--s-2);
		font-size: var(--t-xs);
		color: var(--ink2);
	}
	.who {
		font-weight: var(--w-semi);
		color: var(--ink);
	}
	.words {
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		overflow-wrap: anywhere;
	}
	mark {
		padding: 0 var(--s-h);
		border-radius: var(--r-xs);
		background: var(--sf2);
		color: inherit;
		font-weight: var(--w-bold);
		text-decoration: underline;
	}
	.note {
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	@media (pointer: coarse) {
		.chip {
			min-height: var(--tap);
		}
		.vals input,
		.q {
			min-height: var(--tap);
		}
	}
</style>
