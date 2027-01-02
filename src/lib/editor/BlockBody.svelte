<script lang="ts">
	// Renders a parsed Markdown body (the AST from parseWiki) with Svelte elements only: no
	// {@html} anywhere, so nothing a coordinator types can run as code. Used by the reader
	// and by the editor's live preview.
	//  - pageKey: namespaces the ticked steps in localStorage (one key per guide).
	//  - interactive: false (the editor preview) keeps ticks in memory and never saves them.
	//  - glossary: marks the first use of each glossary term (page.data.terms, root layout) with
	//    the shared Term card (DESIGN.md "Glossary terms"). On by default where interactive.
	//  - places: links the first mention of a hub place the reader can open ("the sound desk
	//    trainer") to it (#lib/hub-places.js, DESIGN.md "Links to hub places"). On by default;
	//    off in editor previews and history. A place link wins over a term on the same words.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import Term from '#lib/components/ui/Term.svelte';
	import { termMatcher, type GlossaryTerm } from '#lib/glossary-match.js';
	import { markLinks, placeMatcher, placesFor, type LinkPiece } from '#lib/hub-places.js';
	import type { AnyRole } from '#lib/capabilities.js';
	import { CALLOUT_LABELS, calloutTitle, layoutBlocks } from '#lib/editor/layout.js';
	import type { Block, CalloutVariant, Inline, ParsedDoc } from '#lib/editor/types.js';

	let {
		doc,
		pageKey,
		tickPrefix = 'cv-ticks',
		interactive = true,
		glossary = interactive,
		places = true,
		sizes = {}
	}: {
		doc: ParsedDoc;
		pageKey?: string;
		/** localStorage key prefix for ticked steps (one app area picks its own, so keys never clash). */
		tickPrefix?: string;
		interactive?: boolean;
		/** Mark glossary terms (first use only). Off in editor previews and history. */
		glossary?: boolean;
		/** Link the first mention of each hub place the reader can open. Off in editor previews. */
		places?: boolean;
		/** Width and height per picture address, so a picture keeps its space while it loads. */
		sizes?: Record<string, { width: number; height: number }>;
	} = $props();

	// Glossary terms and hub places: the text nodes holding a first use on this page, split into
	// pieces. Places come only from the reader's own roles, minus the page they are on.
	const terms = $derived(glossary ? ((page.data as { terms?: GlossaryTerm[] }).terms ?? []) : []);
	const myPlaces = $derived(
		places ? placesFor((page.data as { myRoles?: AnyRole[] }).myRoles, page.url.pathname) : []
	);
	const termMarks = $derived(
		terms.length || myPlaces.length
			? markLinks(
					doc,
					myPlaces.length ? placeMatcher(myPlaces) : null,
					terms.length ? termMatcher(terms) : null
				)
			: new Map<Inline, LinkPiece[]>()
	);

	// The first gallery near the top is on the first screen: load it straight away. Everything
	// further down waits until it is scrolled near (loading="lazy").
	const firstGallery = $derived(
		layoutBlocks(doc.blocks).find((b, i) => b.kind === 'gallery' && i < 4)?.index ?? -1
	);

	const CALLOUTS: Record<
		CalloutVariant,
		{ label: string; icon: 'bulb' | 'info' | 'alert' | 'wrench' }
	> = {
		tip: { label: CALLOUT_LABELS.tip, icon: 'bulb' },
		note: { label: CALLOUT_LABELS.note, icon: 'info' },
		warning: { label: CALLOUT_LABELS.warning, icon: 'alert' },
		fix: { label: CALLOUT_LABELS.fix, icon: 'wrench' }
	};

	// ---- Ticked steps, saved on this device only ----
	let ticks = $state<Record<string, number[]>>({});
	const storeKey = $derived(interactive && pageKey ? `${tickPrefix}:${pageKey}` : null);

	$effect(() => {
		const k = storeKey;
		if (!k) return;
		try {
			const raw = localStorage.getItem(k);
			ticks = raw ? (JSON.parse(raw) as Record<string, number[]>) : {};
		} catch {
			ticks = {};
		}
	});

	function save() {
		if (!storeKey) return;
		try {
			const live = Object.fromEntries(Object.entries(ticks).filter(([, v]) => v.length > 0));
			if (Object.keys(live).length) localStorage.setItem(storeKey, JSON.stringify(live));
			else localStorage.removeItem(storeKey);
		} catch {
			/* private mode or full: ticks just stay in memory */
		}
	}
	const isTicked = (key: string, i: number) => (ticks[key] ?? []).includes(i);
	const doneCount = (key: string) => (ticks[key] ?? []).length;
	function setTick(key: string, i: number, on: boolean) {
		const rest = (ticks[key] ?? []).filter((n) => n !== i);
		ticks = { ...ticks, [key]: on ? [...rest, i] : rest };
		save();
	}
	function clearTicks(key: string) {
		ticks = { ...ticks, [key]: [] };
		save();
	}

	// ---- Copy link to a section ----
	let copied = $state('');
	let copyTimer: ReturnType<typeof setTimeout> | undefined;
	async function copyLink(id: string) {
		const url = `${location.origin}${location.pathname}#${id}`;
		try {
			await navigator.clipboard.writeText(url);
			copied = id;
		} catch {
			// No clipboard permission: put it in the address bar so it can be copied from there.
			location.hash = id;
			copied = id;
		}
		clearTimeout(copyTimer);
		copyTimer = setTimeout(() => (copied = ''), 2200);
	}

	// ---- Picture zoom ----
	let zoomDialog = $state<HTMLDialogElement>();
	let zoom = $state<{ src: string; alt: string } | null>(null);
	let actual = $state(false);
	function openZoom(src: string, alt: string) {
		zoom = { src, alt };
		actual = false;
		zoomDialog?.showModal();
	}

	// ---- Videos ----
	let playing = $state<Record<string, boolean>>({});

	// Printing: open every expander first, then put them back.
	onMount(() => {
		let was: HTMLDetailsElement[] = [];
		const before = () => {
			was = Array.from(document.querySelectorAll<HTMLDetailsElement>('.wb details:not([open])'));
			was.forEach((d) => (d.open = true));
		};
		const after = () => {
			was.forEach((d) => (d.open = false));
			was = [];
		};
		addEventListener('beforeprint', before);
		addEventListener('afterprint', after);
		return () => {
			removeEventListener('beforeprint', before);
			removeEventListener('afterprint', after);
			clearTimeout(copyTimer);
		};
	});

	const external = (href: string) => /^https?:\/\//.test(href);
	const alignOf = (a: 'left' | 'center' | 'right' | null) => a ?? undefined;
</script>

{#snippet termPieces(pieces: LinkPiece[])}{#each pieces as p, i (i)}{#if p.place}<a
				href={p.place.path}
				class="place"
			>
				{p.text}
			</a>{:else if p.term}<Term term={p.term} text={p.text} />{:else}{p.text}{/if}{/each}{/snippet}

{#snippet inlines(list: Inline[])}
	{#each list as n, i (i)}
		{#if n.t === 'text'}{@const pieces = termMarks.get(n)}{#if pieces}{@render termPieces(
					pieces
				)}{:else}{n.text}{/if}
		{:else if n.t === 'strong'}<strong>{@render inlines(n.children)}</strong>
		{:else if n.t === 'em'}<em>{@render inlines(n.children)}</em>
		{:else if n.t === 'code'}<code>{n.text}</code>
		{:else if n.t === 'link'}<a
				href={n.href}
				target={external(n.href) ? '_blank' : undefined}
				rel={external(n.href) ? 'noopener noreferrer' : undefined}
			>
				{@render inlines(n.children)}
			</a>
		{:else if n.t === 'br'}<br />
		{/if}
	{/each}
{/snippet}

{#snippet blocks(list: Block[], path: string)}
	{#each layoutBlocks(list) as item (item.index)}
		{#if item.kind === 'gallery'}
			<div
				class="wide gal"
				class:one={item.images.length === 1}
				class:two={item.images.length === 2}
			>
				{#each item.images as im (im.index)}
					{@const sz = sizes[im.src]}
					<figure class="fig">
						<button type="button" class="zoom" onclick={() => openZoom(im.src, im.alt)}>
							<img
								src={im.src}
								alt={im.alt}
								width={sz?.width}
								height={sz?.height}
								style:--ar={sz ? `${sz.width} / ${sz.height}` : undefined}
								loading={path === 'b' && item.index === firstGallery ? 'eager' : 'lazy'}
								decoding="async"
							/>
							<span class="zoom-tag" aria-hidden="true">
								<Icon name="search" size={16} /> Enlarge
							</span>
							<span class="visually-hidden">Enlarge this picture</span>
						</button>
						{#if im.alt}<figcaption aria-hidden="true">{im.alt}</figcaption>{/if}
					</figure>
				{/each}
			</div>
		{:else}
			{@const b = item.block}
			{@const key = `${path}.${item.index}`}
			{#if b.t === 'heading'}
				<svelte:element this={`h${b.level}`} id={b.id} class="h h{b.level}">
					<span class="h-text">{@render inlines(b.children)}</span>
					{#if interactive}
						<button type="button" class="h-copy" onclick={() => copyLink(b.id)}>
							<Icon name="link" size={18} />
							<span class="h-copy-word" class:shown={copied === b.id}>
								{copied === b.id ? 'Link copied' : 'Copy link'}
							</span>
							<span class="visually-hidden"> to this section</span>
						</button>
					{/if}
				</svelte:element>
			{:else if b.t === 'p'}
				<p>{@render inlines(b.children)}</p>
			{:else if b.t === 'list'}
				<svelte:element
					this={b.ordered ? 'ol' : 'ul'}
					class="list"
					start={b.ordered && b.start !== 1 ? b.start : undefined}
				>
					{#each b.items as item, j (j)}
						<li>{@render blocks(item, `${key}.${j}`)}</li>
					{/each}
				</svelte:element>
			{:else if b.t === 'steps'}
				<div class="steps-wrap">
					<ol class="steps">
						{#each b.items as item, j (j)}
							{@const on = isTicked(key, j)}
							<li class:on>
								<label class="step">
									<input
										type="checkbox"
										class="visually-hidden"
										checked={on}
										onchange={(e) => setTick(key, j, e.currentTarget.checked)}
									/>
									<span class="num" aria-hidden="true">
										<span class="n">{j + 1}</span>
										<span class="tick"><Icon name="check" size={22} stroke={3} /></span>
									</span>
									<span class="step-body">
										<span class="visually-hidden">Step {j + 1}: </span>
										{@render blocks(item, `${key}.${j}`)}
									</span>
								</label>
							</li>
						{/each}
					</ol>
					<div class="steps-foot">
						<p class="count" aria-live="polite">{doneCount(key)} of {b.items.length} done</p>
						{#if doneCount(key) > 0}
							<button type="button" class="clear" onclick={() => clearTicks(key)}>
								Clear ticks
							</button>
						{/if}
					</div>
				</div>
			{:else if b.t === 'callout'}
				{@const c = CALLOUTS[b.variant]}
				<aside class="callout {b.variant}">
					<p class="c-head">
						<Icon name={c.icon} size={22} />
						<span class="c-label">{c.label}</span>
						{#if calloutTitle(b.variant, b.title)}<span class="c-title">{b.title}</span>{/if}
					</p>
					<div class="c-body">{@render blocks(b.blocks, key)}</div>
				</aside>
			{:else if b.t === 'details'}
				<details class="dt">
					<summary>
						<span class="dt-chev" aria-hidden="true"><Icon name="chevron" size={22} /></span>
						<span>{b.summary}</span>
					</summary>
					<div class="dt-body">{@render blocks(b.blocks, key)}</div>
				</details>
			{:else if b.t === 'video'}
				<div class="wide vid">
					{#if playing[key]}
						<iframe
							title="Video"
							src="https://www.youtube-nocookie.com/embed/{b.id}?autoplay=1&rel=0"
							allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
							allowfullscreen
							referrerpolicy="strict-origin-when-cross-origin"
						></iframe>
					{:else}
						<div class="vid-panel">
							<button type="button" class="vid-play" onclick={() => (playing[key] = true)}>
								<Icon name="play" size={24} stroke={2.2} />
								Play video
							</button>
							<p class="vid-note">A video from YouTube. Nothing loads until you press play.</p>
						</div>
					{/if}
				</div>
			{:else if b.t === 'table'}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<div
					class="wide tbl"
					role="region"
					aria-label="Table, scrolls sideways if it is wide"
					tabindex="0"
				>
					<table>
						<thead>
							<tr>
								{#each b.header as h, j (j)}
									<th scope="col" style:text-align={alignOf(b.align[j] ?? null)}>
										{@render inlines(h)}
									</th>
								{/each}
							</tr>
						</thead>
						<tbody>
							{#each b.rows as row, r (r)}
								<tr>
									{#each row as cell, j (j)}
										<td style:text-align={alignOf(b.align[j] ?? null)}>{@render inlines(cell)}</td>
									{/each}
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else if b.t === 'code'}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<pre class="code" tabindex="0"><code>{b.text}</code></pre>
			{:else if b.t === 'quote'}
				<blockquote>{@render blocks(b.blocks, key)}</blockquote>
			{:else if b.t === 'hr'}
				<hr />
			{/if}
		{/if}
	{/each}
{/snippet}

<div class="wb">
	{@render blocks(doc.blocks, 'b')}
</div>

<dialog
	bind:this={zoomDialog}
	class="zoomd"
	aria-label="Enlarged picture"
	onclose={() => (zoom = null)}
	onclick={(e) => {
		if (e.target === zoomDialog) zoomDialog?.close();
	}}
>
	{#if zoom}
		<div class="zbar">
			<button type="button" class="zbtn" onclick={() => (actual = !actual)}>
				{actual ? 'Fit to screen' : 'Full size'}
			</button>
			<button type="button" class="zbtn zclose" onclick={() => zoomDialog?.close()}>Close</button>
		</div>
		<div class="zscroll">
			<img src={zoom.src} alt={zoom.alt} class:actual />
		</div>
	{/if}
</dialog>

<style>
	/* Long reading: the reading size token (18px, 19px from 1024px; Large 20 and 21px; Compact
	   16px), always with --lh-read. Never a fixed size here: Large text must enlarge a guide. */
	.wb {
		font-size: var(--t-read);
		line-height: var(--lh-read);
		color: var(--ink);
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
		min-width: 0;
	}
	.wb > :global(*) {
		max-width: 70ch;
	}
	.wb > :global(.wide) {
		max-width: none;
	}
	.wb :global(p),
	.wb :global(ul),
	.wb :global(ol) {
		margin: 0;
	}
	.wb :global(a) {
		color: var(--acc);
		text-decoration: underline;
		text-underline-offset: 3px;
		font-weight: var(--w-semi);
	}
	.wb :global(code) {
		font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
		font-size: 0.9em;
		padding: 1px var(--s-1h);
		border-radius: var(--r-xs);
		background: var(--sf2);
		box-shadow: var(--ring);
	}

	/* Headings, with a copy-link button that shows on focus, hover, and always on touch. */
	.h {
		position: relative;
		display: flex;
		align-items: flex-start;
		flex-wrap: wrap;
		gap: 0 var(--s-3);
		scroll-margin-top: var(--s-6);
		line-height: var(--lh-head);
		color: var(--ink);
		margin: 0;
	}
	.h2 {
		font-weight: var(--w-bold);
		font-size: var(--t-xl);
		letter-spacing: var(--track-head);
		margin-top: var(--s-4);
	}
	.h3 {
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		margin-top: var(--s-2);
	}
	.h4 {
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	.h-text {
		min-width: 0;
	}
	.h-copy {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-pill);
		background: transparent;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
		opacity: 0;
		margin-block: calc(var(--s-1h) * -1);
		transition:
			opacity var(--dur-2) var(--press),
			background-color var(--dur-1) var(--press);
	}
	.h-copy:focus-visible,
	.h-copy:active {
		opacity: 1;
		background: var(--sf2);
	}
	@media (hover: hover) {
		.h:hover .h-copy {
			opacity: 1;
		}
		.h-copy:hover {
			background: var(--sf2);
		}
	}
	/* Touch: always there, but only the icon until it is used (the word is still read out). */
	@media (hover: none) {
		/* Room for the icon is kept beside a heading of any length, so it never drops to a line of its own. */
		.h:has(.h-copy) .h-text {
			max-width: calc(100% - var(--tap) - var(--s-3));
		}
		.h-copy {
			opacity: 1;
			padding: 0 var(--s-2);
			color: var(--ink3);
		}
		.h-copy-word:not(.shown) {
			position: absolute;
			width: 1px; /* raw-ok: visually hidden */
			height: 1px; /* raw-ok: visually hidden */
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}
	.h-copy-word {
		font-size: var(--t-sm);
	}

	/* Plain lists */
	.list {
		padding-left: 1.4em;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.list :global(.list) {
		margin-top: var(--s-2);
	}
	.list li {
		padding-left: var(--s-1);
	}
	.list li > :global(* + *) {
		margin-top: var(--s-2);
	}

	/* Steps: big numbered rows, the whole row is one checkbox label */
	.steps-wrap {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.steps {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.step {
		display: grid;
		grid-template-columns: 40px minmax(0, 1fr);
		gap: var(--s-4);
		align-items: start;
		min-height: var(--btn-h);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--e-1);
		cursor: pointer;
		transition:
			background-color var(--dur-2) var(--press),
			transform var(--dur-1) var(--press);
	}
	.step:active {
		transform: scale(0.99);
	}
	.step:has(input:focus-visible) {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	.num {
		position: relative;
		width: 40px;
		height: 40px;
		flex-shrink: 0;
		border-radius: var(--r-pill);
		background: var(--accbg);
		color: var(--acc);
		display: grid;
		place-items: center;
		font-weight: var(--w-bold);
		font-size: var(--t-lg);
		line-height: var(--lh-none);
		margin-top: var(--s-h);
		transition:
			background-color var(--dur-2) var(--press),
			color var(--dur-2) var(--press);
	}
	.n,
	.tick {
		grid-area: 1 / 1;
		transition:
			transform var(--dur-3) var(--ease-spring),
			opacity var(--dur-2) var(--press);
	}
	.tick {
		opacity: 0;
		transform: scale(0.4);
	}
	.on .step {
		background: var(--okbg);
	}
	.on .num {
		background: var(--ok);
		color: var(--white);
	}
	.on .n {
		opacity: 0;
		transform: scale(0.4);
	}
	.on .tick {
		opacity: 1;
		transform: scale(1);
	}
	.step-body {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
		padding-top: var(--s-1h);
	}
	.steps-foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.count {
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
		font-variant-numeric: tabular-nums;
	}
	.clear {
		min-height: var(--tap);
		padding: 0 var(--s-4);
		border: 0;
		border-radius: var(--r-pill);
		background: transparent;
		color: var(--acc);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		cursor: pointer;
		box-shadow: var(--ring-2);
	}
	.clear:active {
		transform: scale(0.97);
	}

	/* Callouts: icon, a label word and a 4px left edge, so colour is never the only cue */
	.callout {
		--edge: var(--sky);
		--tint: var(--skybg);
		--lab: var(--acc);
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		padding: var(--s-4) var(--s-5);
		border-radius: var(--r-sm);
		background: var(--tint);
		box-shadow: inset 4px 0 0 var(--edge);
	}
	.callout.tip {
		--edge: var(--ok);
		--tint: var(--okbg);
		--lab: var(--ok);
	}
	.callout.warning {
		--edge: var(--warn);
		--tint: var(--warnbg);
		--lab: var(--warn);
	}
	.callout.fix {
		--edge: var(--bad);
		--tint: var(--badbg);
		--lab: var(--badink);
	}
	.c-head {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--s-2);
		color: var(--lab);
		font-weight: var(--w-bold);
	}
	.c-title {
		color: var(--ink);
	}
	.c-body {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}

	/* Expanders */
	.dt {
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--e-1);
		overflow: hidden;
	}
	.dt summary {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--btn-h);
		padding: var(--s-2) var(--s-4);
		font-weight: var(--w-bold);
		cursor: pointer;
		list-style: none;
		transition: background-color var(--dur-1) var(--press);
	}
	.dt summary::-webkit-details-marker {
		display: none;
	}
	.dt summary:hover {
		background: var(--sf2);
	}
	.dt summary:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: -3px;
	}
	.dt-chev {
		display: flex;
		flex-shrink: 0;
		color: var(--ink2);
		transition: transform var(--dur-2) var(--ease-out);
	}
	.dt[open] .dt-chev {
		transform: rotate(90deg);
	}
	.dt-body {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding: var(--s-2) var(--s-5) var(--s-5);
		border-top: 1px solid var(--ln);
		padding-top: var(--s-4);
	}

	/* Pictures */
	/* Pictures: a run of them is one gallery, one shape, each with its description under it */
	.gal {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
		gap: var(--s-5) var(--s-4);
	}
	.gal.two {
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
	}
	.gal.one {
		grid-template-columns: minmax(0, 40rem);
	}
	.fig {
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
	}
	.zoom {
		position: relative;
		display: block;
		width: 100%;
		padding: 0;
		border: 0;
		background: var(--sf2);
		border-radius: var(--r-sm);
		cursor: zoom-in;
		overflow: hidden;
		box-shadow: var(--e-1);
	}
	.zoom img {
		display: block;
		width: 100%;
		aspect-ratio: 4 / 3;
		object-fit: cover;
		transition: transform var(--dur-2) var(--ease-out);
	}
	.gal.one .zoom img {
		/* Its own shape, known before it loads (--ar from the stored size), so nothing jumps. */
		aspect-ratio: var(--ar, auto);
		height: auto;
		max-height: 32rem;
		object-fit: contain;
	}
	@media (hover: hover) {
		.zoom:hover img {
			transform: scale(1.02);
		}
	}
	.zoom:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 3px;
	}
	.zoom-tag {
		position: absolute;
		right: var(--s-2);
		bottom: var(--s-2);
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: 30px;
		padding: 0 var(--s-2h);
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--chrome) 88%, transparent);
		color: var(--white);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	/* One picture per row on phones: show it whole, never cropped. */
	@media (max-width: 639.98px) {
		.zoom img {
			aspect-ratio: var(--ar, auto);
			height: auto;
			max-height: 70vh;
			object-fit: contain;
		}
	}
	figcaption {
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	@media (prefers-reduced-motion: reduce) {
		.zoom img {
			transition: none;
		}
	}
	.zoomd {
		width: 100%;
		max-width: 100%;
		height: 100dvh;
		max-height: 100dvh;
		margin: 0;
		padding: 0;
		border: 0;
		background: var(--chrome);
		color: var(--white);
	}
	.zoomd[open] {
		display: flex;
		flex-direction: column;
	}
	.zoomd::backdrop {
		background: var(--scrim);
	}
	.zbar {
		display: flex;
		justify-content: flex-end;
		gap: var(--s-3);
		padding: var(--s-3) var(--s-4);
	}
	.zbtn {
		min-height: var(--btn-h);
		padding: 0 var(--s-6);
		border: 0;
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--white) 16%, transparent);
		color: var(--white);
		font: inherit;
		font-weight: var(--w-bold);
		cursor: pointer;
	}
	.zclose {
		background: var(--white);
		color: var(--acc);
	}
	.zscroll {
		flex: 1;
		min-height: 0;
		overflow: auto;
		display: grid;
		place-items: center;
		padding: 0 var(--s-4) var(--s-4);
		touch-action: pan-x pan-y pinch-zoom;
	}
	.zscroll img {
		max-width: 100%;
		max-height: 100%;
		object-fit: contain;
		border-radius: var(--r-sm);
		background: var(--white);
	}
	.zscroll img.actual {
		max-width: none;
		max-height: none;
	}

	/* Video facade */
	.vid {
		max-width: 56rem;
	}
	.vid-panel {
		aspect-ratio: 16 / 9;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--s-4);
		padding: var(--s-4);
		border-radius: var(--r-lg);
		background: var(--chrome);
		color: var(--white);
		text-align: center;
	}
	.vid-play {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2h);
		min-height: var(--btn-h-lg);
		padding: 0 var(--s-8);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--white);
		color: var(--acc);
		font: inherit;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		cursor: pointer;
		transition: transform var(--dur-1) var(--press);
	}
	.vid-play:active {
		transform: scale(0.97);
	}
	.vid-play:focus-visible {
		outline: 3px solid var(--side-mark);
		outline-offset: 3px;
	}
	.vid-note {
		font-size: var(--t-sm);
		color: var(--side-ink);
	}
	.vid iframe {
		display: block;
		width: 100%;
		aspect-ratio: 16 / 9;
		border: 0;
		border-radius: var(--r-lg);
	}

	/* Tables scroll inside their own box */
	.tbl {
		overflow-x: auto;
		border-radius: var(--r-sm);
		box-shadow: var(--e-1);
		background: var(--sf);
	}
	.tbl:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	table {
		border-collapse: collapse;
		width: 100%;
		min-width: 28rem;
		font-size: var(--t-base);
		line-height: var(--lh-body);
	}
	th,
	td {
		padding: var(--s-3) var(--s-4);
		text-align: left;
		vertical-align: top;
		border-bottom: 1px solid var(--ln);
	}
	th {
		background: var(--sf2);
		font-weight: var(--w-bold);
	}
	tbody tr:last-child td {
		border-bottom: 0;
	}

	.code {
		margin: 0;
		padding: var(--s-4);
		overflow-x: auto;
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: var(--ring);
		font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
		font-size: var(--t-base);
		line-height: var(--lh-body);
	}
	.code code {
		padding: 0;
		background: none;
		box-shadow: none;
		font-size: inherit;
	}
	blockquote {
		margin: 0;
		padding: var(--s-1) 0 var(--s-1) var(--s-5);
		border-left: 4px solid var(--ln2);
		color: var(--ink2);
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	hr {
		border: 0;
		border-top: 1px solid var(--ln);
		width: 100%;
	}

	@media (prefers-reduced-motion: reduce) {
		.step:active,
		.clear:active,
		.vid-play:active {
			transform: none;
		}
		.n,
		.tick,
		.dt-chev,
		.num,
		.step {
			transition: none;
		}
	}

	/* Print: black on white, every expander open (the page opens them), steps as empty boxes */
	@media print {
		.wb {
			font-size: 12pt;
			color: #000;
			gap: 10pt;
		}
		.wb > :global(*) {
			max-width: none;
		}
		.h-copy,
		.zoom-tag,
		.steps-foot,
		.vid-panel {
			display: none;
		}
		.wb :global(a) {
			color: #000;
			text-decoration: underline;
		}
		.wb :global(a[href^='http']::after) {
			content: ' (' attr(href) ')';
			font-weight: 400;
			font-size: 0.85em;
		}
		.step,
		.dt,
		.callout,
		.tbl {
			box-shadow: none;
			background: #fff;
			border: 1px solid #000;
			break-inside: avoid;
		}
		.callout {
			border-left-width: 4px;
		}
		.num,
		.on .num {
			background: #fff;
			color: #000;
			border: 2px solid #000;
			border-radius: 4px;
		}
		.tick,
		.on .tick {
			display: none;
		}
		.on .n {
			opacity: 1;
			transform: none;
		}
		.on .step {
			background: #fff;
		}
		.c-head,
		.c-title {
			color: #000;
		}
		.dt-body {
			display: flex;
		}
		.wb img {
			max-width: 100%;
			break-inside: avoid;
		}
		.zoom {
			box-shadow: none;
		}
		.zoomd {
			display: none;
		}
	}
</style>
