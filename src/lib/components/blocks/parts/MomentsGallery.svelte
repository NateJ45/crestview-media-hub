<script lang="ts">
	// "Sundays at Crestview" as a scroll-driven gallery (polish round, stream 3, 2026-12-02),
	// replacing the strip's count and arrows. From 1024px with motion allowed: a CSS-sticky
	// screen inside a tall track (never pinned); as the page scrolls, three rows of pictures of
	// mixed shapes slide sideways, the middle row the other way and a little slower, after
	// opening 1.3 times larger and settling. Everywhere else (phones, reduced motion, no script):
	// a plain grid of the same pictures. Every picture is a button that opens it bigger: the
	// picture grows from its tile into a dialog (Close, Previous, Next, arrow keys, Escape; focus
	// goes back to the tile). A clip shows its poster in the gallery and plays with its own
	// controls in the bigger view (muted; not by itself under reduced motion). No captions:
	// names never appear, and the alt text is the library's own.
	import { onMount, tick } from 'svelte';
	import { trackProgress } from '#lib/blocks/hub-preview.js';
	import {
		galleryEcho,
		galleryPan,
		galleryRows,
		galleryShape,
		galleryZoom,
		yearEvents,
		type Moment
	} from '#lib/blocks/moments.js';
	import Icon from '#lib/components/Icon.svelte';
	import { posterFor } from '#lib/poster.js';

	// `joined`: the band under this one is the same tint and carries on from it (ui:space reads it).
	let {
		id,
		title,
		tiles,
		joined = false,
		indexed = false
	}: { id: string; title: string; tiles: Moment[]; joined?: boolean; indexed?: boolean } = $props();
	const headId = $derived(`${id}-h`);
	const rows = $derived(galleryRows(tiles.length));

	let track = $state<HTMLElement>();
	let stage = $state<HTMLElement>();
	let canvas = $state<HTMLElement>();
	let dlg = $state<HTMLDialogElement>();
	let open = $state(-1);
	const buttons: HTMLButtonElement[] = [];
	const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	const cur = $derived(open >= 0 ? tiles[open] : undefined);

	// The year's index (home): one row per event; choosing one opens that event's pictures in the
	// same dialog, and Previous and Next stay inside it. `scope` = the tile indexes the dialog steps
	// through (null = the whole wall).
	const events = $derived(indexed ? yearEvents(tiles) : []);
	let scope = $state<number[] | null>(null);
	let active = $state(0);
	let returnTo: HTMLElement | undefined;
	const places = $derived(scope ?? tiles.map((_, i) => i));
	const at = $derived(places.indexOf(open));
	const pad = (n: number) => String(n).padStart(2, '0');
	function openEvent(e: (typeof events)[number], from: HTMLElement) {
		scope = e.tiles;
		returnTo = from;
		void show(e.tiles[0], from);
	}

	onMount(() => {
		const desk = matchMedia('(min-width: 1024px)');
		const rm = matchMedia('(prefers-reduced-motion: reduce)');
		let raf = 0;
		function frame() {
			raf = 0;
			if (!track || !stage || !canvas) return;
			const live = desk.matches && !rm.matches;
			const lines = [...canvas.children] as HTMLElement[];
			if (!live) {
				canvas.style.removeProperty('transform');
				lines.forEach((l) => l.style.removeProperty('transform'));
				return;
			}
			const r = track.getBoundingClientRect();
			const p = trackProgress(r.top, 0, r.height, stage.offsetHeight);
			canvas.style.transform = `scale(${galleryZoom(p)})`;
			const view = stage.clientWidth;
			lines.forEach((l, i) => {
				l.style.transform = `translateX(${galleryPan(p, l.scrollWidth - view, i)}px)`;
			});
		}
		const queue = () => {
			if (!raf) raf = requestAnimationFrame(frame);
		};
		frame();
		addEventListener('scroll', queue, { passive: true });
		addEventListener('resize', queue);
		desk.addEventListener('change', queue);
		rm.addEventListener('change', queue);
		return () => {
			removeEventListener('scroll', queue);
			removeEventListener('resize', queue);
			desk.removeEventListener('change', queue);
			rm.removeEventListener('change', queue);
			if (raf) cancelAnimationFrame(raf);
		};
	});

	// The picture grows from its tile into the dialog (transform only).
	async function show(i: number, origin?: HTMLElement) {
		if (!origin) scope = null;
		const from = (origin ?? buttons[i])?.getBoundingClientRect();
		open = i;
		if (!dlg) return;
		if (!dlg.open) dlg.showModal();
		await tick();
		const media = dlg.querySelector<HTMLElement>('.big');
		if (!from || !media || calm()) return;
		const to = media.getBoundingClientRect();
		if (!to.width || !to.height) return;
		const dx = from.left + from.width / 2 - (to.left + to.width / 2);
		const dy = from.top + from.height / 2 - (to.top + to.height / 2);
		const s = Math.min(from.width / to.width, from.height / to.height);
		media.animate(
			[
				{ transform: `translate(${dx}px, ${dy}px) scale(${s})`, borderRadius: '24px' },
				{ transform: 'none', borderRadius: '16px' }
			],
			{ duration: 560, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
		);
	}
	function step(by: number) {
		if (!places.length) return;
		const n = places.length;
		open = places[(Math.max(0, at) + by + n) % n];
	}
	function close() {
		dlg?.close();
	}
	function onClosed() {
		const i = open;
		open = -1;
		const back = scope ? returnTo : buttons[i];
		scope = null;
		back?.focus({ preventScroll: true });
	}
	function onKey(e: KeyboardEvent) {
		if (e.key === 'ArrowRight') step(1);
		else if (e.key === 'ArrowLeft') step(-1);
		else return;
		e.preventDefault();
	}
	// A tap on the dark backdrop (outside the picture and controls) closes it.
	function onBackdrop(e: MouseEvent) {
		if (e.target === dlg) close();
	}
</script>

{#snippet tile(m: Moment, i: number)}
	<button
		type="button"
		class="tile"
		style:--shape={galleryShape(i)}
		bind:this={buttons[i]}
		aria-label="{m.video ? 'Play clip' : 'Open picture'}: {m.alt}"
		onclick={() => show(i)}
	>
		<img
			src={m.still!.src}
			srcset={m.still!.srcset}
			sizes="(min-width: 1024px) 30vw, 50vw"
			alt=""
			loading={i < 4 ? 'eager' : 'lazy'}
			decoding="async"
			style:object-position={m.still!.position}
		/>
		{#if m.video}<span class="clip" aria-hidden="true"><Icon name="play" size={18} /></span>{/if}
	</button>
{/snippet}

<section
	class="mg"
	class:indexed={events.length > 0}
	{id}
	aria-labelledby={headId}
	data-joined={joined ? '' : undefined}
>
	{#if events.length}
		<div class="yi">
			<h2 id={headId} class="pub-display-2">{title}</h2>
			<div class="yi-body">
				<ol class="yi-list">
					{#each events as e, n (e.key)}
						<li class:on={n === active}>
							<button
								type="button"
								class="yi-row"
								aria-label="{e.name}{e.when ? `, ${e.when}` : ''}: open its pictures"
								onmouseenter={() => (active = n)}
								onfocus={() => (active = n)}
								onclick={(ev) => openEvent(e, ev.currentTarget)}
							>
								<span class="yi-n" aria-hidden="true">{pad(n + 1)}</span>
								<span class="yi-name">{e.name}</span>
								<span class="yi-when" aria-hidden="true">{e.when ?? ''}</span>
								<span class="yi-thumb" aria-hidden="true">
									<img
										src={tiles[e.tiles[0]].still!.src}
										srcset={tiles[e.tiles[0]].still!.srcset}
										sizes="96px"
										alt=""
										loading="lazy"
										decoding="async"
										style:object-position={tiles[e.tiles[0]].still!.position}
									/>
								</span>
							</button>
						</li>
					{/each}
				</ol>
				<!-- From 1024px one big thumbnail follows the active row; phones use the row's own. -->
				<div class="yi-peek" aria-hidden="true">
					{#each events as e, n (e.key)}
						<img
							class:on={n === active}
							src={tiles[e.tiles[0]].still!.src}
							srcset={tiles[e.tiles[0]].still!.srcset}
							sizes="(min-width: 1024px) 36vw, 1px"
							alt=""
							loading="lazy"
							decoding="async"
							style:object-position={tiles[e.tiles[0]].still!.position}
						/>
					{/each}
				</div>
			</div>
		</div>
	{/if}
	<div class="track" bind:this={track}>
		<div class="stage" bind:this={stage}>
			{#if events.length}
				<div class="head"><p class="wall-label">All the pictures</p></div>
			{:else}
				<div class="head">
					<h2 id={headId} class="pub-display-2">{title}</h2>
				</div>
			{/if}
			<!-- One list for every layout: rows on the wide stage, a plain grid otherwise. -->
			<div class="canvas" role="group" aria-label="{title}, pictures and clips" bind:this={canvas}>
				{#each rows as row, r (r)}
					<ul class="line">
						{#each row as i (i)}
							<li>{@render tile(tiles[i], i)}</li>
						{/each}
						<!-- Decorative repeats so the row overflows the wide stage and can slide. -->
						{#each galleryEcho(row.length, tiles.length, r) as i, k (k)}
							<li class="echo" aria-hidden="true" inert>
								<span class="tile" style:--shape={galleryShape(row.length + k + r)}>
									<img
										src={tiles[i].still!.src}
										srcset={tiles[i].still!.srcset}
										sizes="30vw"
										alt=""
										loading="lazy"
										decoding="async"
										style:object-position={tiles[i].still!.position}
									/>
								</span>
							</li>
						{/each}
					</ul>
				{/each}
			</div>
		</div>
	</div>
</section>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events -->
<dialog
	class="viewer"
	bind:this={dlg}
	aria-label="{title}, bigger"
	onclose={onClosed}
	onkeydown={onKey}
	onclick={onBackdrop}
>
	{#if cur}
		<div class="box">
			{#if cur.video}
				<!-- svelte-ignore a11y_media_has_caption -->
				<video
					class="big"
					src={cur.video.src}
					poster={posterFor(cur.video.posterSet, innerWidth * 0.9, cur.video.poster) ??
						cur.still?.src}
					controls
					muted
					playsinline
					loop
					autoplay={!calm()}
					aria-label={cur.alt}
				></video>
			{:else if cur.still}
				<img class="big" src={cur.still.src} srcset={cur.still.srcset} sizes="90vw" alt={cur.alt} />
			{/if}
			<div class="bar">
				<button type="button" class="ctl" aria-label="Previous" onclick={() => step(-1)}>
					<Icon name="arrow-left" size={20} />
				</button>
				<span class="count" aria-live="polite">{Math.max(0, at) + 1} / {places.length}</span>
				<button type="button" class="ctl" aria-label="Next" onclick={() => step(1)}>
					<Icon name="arrow-right" size={20} />
				</button>
				<button type="button" class="ctl close" aria-label="Close" onclick={close}>
					<Icon name="close" size={20} />
				</button>
			</div>
		</div>
	{/if}
</dialog>

<style>
	.mg {
		position: relative;
		isolation: isolate;
		scroll-margin-top: var(--pub-anchor);
		background: var(--pub-tint);
		color: var(--pub-ink);
	}
	.stage {
		display: grid;
		gap: var(--pub-stack-2);
		padding: var(--pub-section) var(--pub-gutter);
		max-width: calc(var(--pub-max));
		margin-inline: auto;
	}
	.head h2 {
		margin: 0;
	}
	.canvas {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--pub-grid-gap);
	}
	/* Flat: the rows melt into one grid (display: contents keeps one list per row for the stage). */
	.line {
		display: contents;
		list-style: none;
	}
	.line li {
		min-width: 0;
	}
	/* Repeats exist only on the wide stage. */
	.line .echo {
		display: none;
	}
	.echo .tile {
		cursor: default;
	}
	.tile {
		position: relative;
		display: block;
		width: 100%;
		aspect-ratio: 4 / 5;
		padding: 0;
		border: 0;
		border-radius: var(--r-xl);
		overflow: hidden;
		background: var(--sf);
		cursor: zoom-in;
		transition: transform var(--dur-2) var(--ease-out);
	}
	.tile img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: transform var(--dur-3) var(--ease-out);
	}
	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		.tile:hover img {
			transform: scale(1.04);
		}
	}
	.tile:active {
		transform: scale(0.985);
	}
	.tile:focus-visible,
	.ctl:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 3px;
	}
	.clip {
		position: absolute;
		left: var(--s-3);
		bottom: var(--s-3);
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: 50%;
		color: var(--white);
		background: color-mix(in srgb, var(--black) 60%, transparent);
	}
	/* Phones (2026-12-05 polish pass): the same three rows as the wide stage, each one a swipe
	   row out to the screen edges, instead of a two-column grid about five screens tall. Every
	   tile is still a button in reading order; the second row starts half a tile in, so the
	   three never line up into a table. */
	@media (max-width: 639.98px) {
		.canvas {
			grid-template-columns: minmax(0, 1fr);
			margin-inline: calc(-1 * var(--pub-gutter));
		}
		.line {
			display: flex;
			gap: var(--pub-grid-gap);
			margin: 0;
			padding: var(--s-1) var(--pub-gutter);
			overflow-x: auto;
			overscroll-behavior-x: contain;
			scroll-snap-type: x proximity;
			scroll-padding-inline: var(--pub-gutter);
			scrollbar-width: none;
		}
		.line::-webkit-scrollbar {
			display: none;
		}
		.line:nth-child(2) {
			padding-inline-start: calc(var(--pub-gutter) + 19vw);
		}
		.line li {
			flex: none;
			width: 38vw;
			scroll-snap-align: start;
		}
	}
	@media (min-width: 640px) {
		.canvas {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (min-width: 1024px) {
		.canvas {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}

	/* ---------- The stage: wide screens with motion allowed (chosen before first paint) ---------- */
	@media (min-width: 1024px) and (prefers-reduced-motion: no-preference) {
		:global(html.js:not(.calm)) .mg .track {
			height: 260svh;
		}
		:global(html.js:not(.calm)) .mg .stage {
			position: sticky;
			top: 0;
			height: 100svh;
			max-width: none;
			/* One column the width of the screen: the rows are wider and must not widen it. */
			grid-template-columns: minmax(0, 1fr);
			grid-template-rows: auto minmax(0, 1fr);
			gap: var(--pub-stack-2);
			padding: calc(var(--topline-h) + var(--s-4)) 0 var(--dock-clear);
			overflow: hidden;
		}
		:global(html.js:not(.calm)) .mg .head {
			padding-inline: max(var(--pub-gutter), (100% - var(--pub-max)) / 2 + var(--pub-gutter));
		}
		:global(html.js:not(.calm)) .mg .canvas {
			display: grid;
			grid-template-columns: none;
			grid-template-rows: repeat(3, minmax(0, 1fr));
			gap: var(--pub-grid-gap);
			min-height: 0;
			transform-origin: 50% 40%;
			will-change: transform;
		}
		:global(html.js:not(.calm)) .mg .line {
			display: flex;
			gap: var(--pub-grid-gap);
			margin: 0;
			padding: 0 var(--pub-gutter);
			width: max-content;
			height: 100%;
			will-change: transform;
		}
		:global(html.js:not(.calm)) .mg .line li {
			height: 100%;
		}
		:global(html.js:not(.calm)) .mg .line .echo {
			display: block;
		}
		:global(html.js:not(.calm)) .mg .tile {
			width: auto;
			height: 100%;
			aspect-ratio: var(--shape);
		}
	}

	/* ---------- The year's index (home) ---------- */
	.yi {
		display: grid;
		gap: var(--pub-stack-2);
		padding: var(--pub-section) var(--pub-gutter) 0;
		max-width: var(--pub-max);
		margin-inline: auto;
	}
	.yi h2,
	.wall-label {
		margin: 0;
	}
	.wall-label {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--ink2);
	}
	.yi-list {
		margin: 0;
		padding: 0;
		list-style: none;
		border-top: 1px solid var(--ln);
	}
	.yi-list li {
		border-bottom: 1px solid var(--ln);
	}
	.yi-row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		column-gap: var(--s-4);
		width: 100%;
		min-height: var(--tap);
		padding: var(--s-4) 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
		transition: padding var(--dur-2) var(--ease-out);
	}
	.yi-n {
		grid-row: 1 / span 2;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
		color: var(--ink2);
	}
	.yi-name {
		grid-column: 2;
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		text-wrap: balance;
	}
	.yi-when {
		grid-column: 2;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.yi-when:empty {
		display: none;
	}
	.yi-thumb {
		grid-column: 3;
		grid-row: 1 / span 2;
		width: 56px;
		height: 56px;
		overflow: hidden;
		border-radius: var(--r-lg);
		background: var(--sf);
	}
	.yi-thumb img,
	.yi-peek img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.yi-row:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.yi-peek {
		display: none;
	}
	@media (min-width: 1024px) {
		.yi-body {
			display: grid;
			grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
			gap: var(--pub-grid-gap);
			align-items: start;
		}
		.yi-name {
			font-size: var(--t-display);
		}
		.yi-n {
			width: 3ch;
		}
		.yi-thumb {
			display: none;
		}
		.yi-row {
			padding-block: var(--s-5);
			min-height: 5.5rem;
		}
		li.on .yi-row {
			padding-inline-start: var(--s-4);
		}
		li:not(.on) .yi-name,
		li:not(.on) .yi-n,
		li:not(.on) .yi-when {
			color: var(--ink2);
		}
		li.on .yi-name,
		li.on .yi-n {
			color: var(--ink);
		}
		.yi-peek {
			display: block;
			position: sticky;
			top: calc(var(--topline-h) + var(--s-5));
			aspect-ratio: 4 / 5;
			overflow: hidden;
			border-radius: var(--r-xl);
			background: var(--sf);
		}
		.yi-peek img {
			position: absolute;
			inset: 0;
			opacity: 0;
			transition: opacity var(--dur-2) var(--ease-out);
		}
		.yi-peek img.on {
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.yi-row,
		.yi-peek img {
			transition: none;
		}
	}
	/* With the index above, the wall is the proof and runs shorter. */
	@media (min-width: 1024px) and (prefers-reduced-motion: no-preference) {
		:global(html.js:not(.calm)) .mg.indexed .track {
			height: 200svh;
		}
	}

	/* ---------- The bigger view ---------- */
	.viewer {
		width: 100vw;
		max-width: none;
		height: 100dvh;
		max-height: none;
		margin: 0;
		padding: var(--s-4);
		border: 0;
		background: transparent;
		color: var(--white);
	}
	.viewer::backdrop {
		background: color-mix(in srgb, var(--pub-stage) 92%, transparent);
	}
	.viewer[open] {
		display: grid;
		place-items: center;
		animation: mg-in var(--dur-2) var(--ease-out);
	}
	.box {
		display: grid;
		justify-items: center;
		gap: var(--s-3);
		max-width: 100%;
	}
	.big {
		display: block;
		max-width: min(92vw, 1400px);
		max-height: calc(100dvh - 140px);
		width: auto;
		height: auto;
		border-radius: var(--r-lg);
		object-fit: contain;
		background: var(--black);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	.count {
		min-width: 4.5em;
		text-align: center;
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
	.ctl {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		color: var(--white);
		background: color-mix(in srgb, var(--white) 14%, transparent);
		cursor: pointer;
	}
	.close {
		margin-left: var(--s-3);
	}
	@keyframes mg-in {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.viewer[open] {
			animation: none;
		}
		.tile,
		.tile img {
			transition: none;
		}
	}
</style>
