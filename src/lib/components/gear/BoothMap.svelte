<script lang="ts">
	// The booth map viewer (docs/BOOTH-MAP-PLAN.md): the picture, a zoom bar, the line key and the
	// text version below it. The picture is plain SVG; a box is a button (tap or Enter opens its
	// sheet). The text version lists every box and what it connects to, so a phone never needs the
	// picture: tap a row, then follow "Gets signal from" and "Sends signal to".
	import { untrack } from 'svelte';
	import { Button, Card, ListRow, Sheet } from '#lib/components/ui/index.js';
	import {
		boxName,
		LINE_KIND_INFO,
		LINE_KINDS,
		lineWords,
		linePath,
		textVersion,
		type ViewBox,
		type ViewMap
	} from '#lib/gear-map.js';
	import { GEAR_ICON_PATHS } from '#lib/gear-icons.js';
	import { GEAR_KIND_WORDS, gearHref, jobWords } from '#lib/gear.js';
	import type { GearPhoto } from '#lib/server/gear.js';
	import GearState from './GearState.svelte';
	import GearTile from './GearTile.svelte';

	let {
		map,
		photos = {},
		pick = ''
	}: {
		map: ViewMap;
		/** Library photos by the `media:<id>` a gear item holds. */
		photos?: Record<string, GearPhoto>;
		/** A box to open when the page loads (`?pick=`). */
		pick?: string;
	} = $props();

	let picked = $state<string | null>(
		untrack(() => (map.boxes.some((b) => b.id === pick) ? pick : null))
	);
	let sheetOpen = $state(untrack(() => !!picked));
	let viewport = $state(0);
	let zoom = $state(1);

	// The picture starts fitted to the width of its box (a phone sees the whole thing at once).
	const fit = $derived(viewport ? Math.min(1, viewport / map.width) : 1);
	const scale = $derived(fit * zoom);

	const byId = $derived(new Map(map.boxes.map((b) => [b.id, b])));
	const rows = $derived(textVersion(map));
	const current = $derived(picked ? (byId.get(picked) ?? null) : null);
	const currentRow = $derived(rows.find((r) => r.box.id === picked) ?? null);
	const used = $derived(LINE_KINDS.filter((k) => map.lines.some((l) => l.kind === k)));

	function choose(id: string) {
		picked = id;
		sheetOpen = true;
	}
	const step = (f: number) => (zoom = Math.min(4, Math.max(0.5, Math.round(zoom * f * 100) / 100)));

	const ellipsis = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
	const kindWords = (b: ViewBox) => (b.gear ? GEAR_KIND_WORDS[b.gear.kind] : 'Label');
	const summary = (b: ViewBox) =>
		[
			b.gone ? 'Retired item' : kindWords(b),
			b.gear && b.gear.state !== 'working'
				? b.gear.state === 'out'
					? 'Out of action'
					: 'Watch it'
				: null
		]
			.filter(Boolean)
			.join(', ');
	const tint = (b: ViewBox) => (b.gear?.job ? `var(--${b.gear.job})` : 'var(--ink2)');
	const maxChars = (b: ViewBox) => Math.max(6, Math.floor((b.w - 62) / 9));
	const uid = $props.id();
</script>

<div class="viewer">
	<div class="bar">
		<div class="zoom" role="group" aria-label="Zoom">
			<Button variant="secondary" size="sm" onclick={() => step(1 / 1.25)} disabled={zoom <= 0.5}>
				Zoom out
			</Button>
			<Button variant="secondary" size="sm" onclick={() => step(1.25)} disabled={zoom >= 4}>
				Zoom in
			</Button>
			<Button variant="quiet" size="sm" onclick={() => (zoom = 1)} disabled={zoom === 1}>
				Fit
			</Button>
		</div>
		{#if used.length}
			<ul class="key" aria-label="Line key">
				{#each used as k (k)}
					<li>
						<svg width="36" height="10" viewBox="0 0 36 10" aria-hidden="true">
							<line
								x1="1"
								y1="5"
								x2="35"
								y2="5"
								stroke="currentColor"
								stroke-width="2"
								stroke-dasharray={LINE_KIND_INFO[k].dash}
							/>
						</svg>
						{LINE_KIND_INFO[k].word}
					</li>
				{/each}
			</ul>
		{/if}
	</div>

	<!-- A scrollable region is keyboard reachable (arrow keys pan it). -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		class="frame"
		bind:clientWidth={viewport}
		tabindex="0"
		role="region"
		aria-label="Map of {map.room}"
	>
		<svg
			width={map.width * scale}
			height={map.height * scale}
			viewBox="0 0 {map.width} {map.height}"
			role="group"
			aria-label="{map.name}. The text version below lists every box and what it connects to."
		>
			<defs>
				<marker
					id="arrow-{uid}"
					viewBox="0 0 10 10"
					refX="9"
					refY="5"
					markerWidth="9"
					markerHeight="9"
					orient="auto-start-reverse"
				>
					<path d="M0 0L10 5L0 10z" class="arrow" />
				</marker>
			</defs>

			{#each map.lines as l (l.id)}
				{@const a = byId.get(l.from)}
				{@const b = byId.get(l.to)}
				{#if a && b}
					{@const p = linePath(a, b)}
					<g class="line">
						<title>{boxName(a)} to {boxName(b)}: {lineWords(l.kind, l.label)}</title>
						<path
							d={p.d}
							fill="none"
							stroke-width="2.5"
							stroke-dasharray={LINE_KIND_INFO[l.kind].dash}
							marker-end="url(#arrow-{uid})"
						/>
						{#if l.label}
							<text x={p.mid.x} y={p.mid.y - 6} text-anchor="middle" class="line-label">
								{l.label}
							</text>
						{/if}
					</g>
				{/if}
			{/each}

			{#each map.boxes as b (b.id)}
				<g
					class="box"
					class:picked={picked === b.id}
					class:plain={!b.gear}
					transform="translate({b.x} {b.y})"
					role="button"
					tabindex="0"
					aria-label="{boxName(b)}. {summary(b)}. Open details."
					aria-pressed={picked === b.id}
					onclick={() => choose(b.id)}
					onkeydown={(e) => {
						if (e.key === 'Enter' || e.key === ' ') {
							e.preventDefault();
							choose(b.id);
						}
					}}
				>
					<rect
						class="face"
						width={b.w}
						height={b.h}
						rx="8"
						stroke-dasharray={b.gone ? '5 4' : ''}
					/>
					{#if b.gear}
						<rect class="tint" width="6" height={b.h} rx="3" style:fill={tint(b)} />
						<g class="icon" transform="translate(16 {(b.h - 24) / 2})" style:color={tint(b)}>
							<path d={GEAR_ICON_PATHS[b.gear.kind]} />
						</g>
					{/if}
					<text
						class="name"
						x={b.gear ? 50 : b.w / 2}
						y={b.gear && b.gear.state !== 'working' ? b.h / 2 - 4 : b.h / 2}
						text-anchor={b.gear ? 'start' : 'middle'}
						dominant-baseline="central"
					>
						{ellipsis(boxName(b), maxChars(b))}
					</text>
					{#if b.gear && b.gear.state !== 'working'}
						<g class="lamp {b.gear.state}" transform="translate(50 {b.h / 2 + 8})">
							{#if b.gear.state === 'watch'}
								<path d="M7 1L13 12H1zM7 5.200v3M7 10v.1" />
							{:else}
								<path d="M2 2l10 10M12 2L2 12" />
							{/if}
							<text x="20" y="7" dominant-baseline="central">
								{b.gear.state === 'out' ? 'Out of action' : 'Watch it'}
							</text>
						</g>
					{/if}
				</g>
			{/each}
		</svg>
	</div>

	<Card title="Text version" figure={map.boxes.length} pad="flush">
		{#if rows.length}
			<ul class="ui-list">
				{#each rows as r (r.box.id)}
					<ListRow
						title={boxName(r.box)}
						facts={[
							r.box.gone ? 'Retired item' : kindWords(r.box),
							r.box.gear && r.box.gear.state !== 'working'
								? r.box.gear.state === 'out'
									? 'Out of action'
									: 'Watch it'
								: null,
							`${r.from.length} in, ${r.to.length} out`
						]}
						selected={picked === r.box.id}
						onclick={() => choose(r.box.id)}
					>
						{#snippet leading()}
							{#if r.box.gear}
								<GearTile
									kind={r.box.gear.kind}
									job={r.box.gear.job}
									size={36}
									photo={photos[r.box.gear.photo] ?? null}
								/>
							{/if}
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		{:else}
			<p class="none">Nothing is on this map yet.</p>
		{/if}
	</Card>
</div>

<Sheet
	bind:open={sheetOpen}
	title={current ? boxName(current) : ''}
	subtitle={current
		? [
				current.gone ? 'Retired item' : kindWords(current),
				current.gear ? jobWords(current.gear.job) : null
			]
				.filter(Boolean)
				.join(' · ')
		: ''}
	side="right"
	veil="light"
>
	{#if current && currentRow}
		<div class="head">
			{#if current.gear}
				<GearTile
					kind={current.gear.kind}
					job={current.gear.job}
					size={72}
					photo={photos[current.gear.photo] ?? null}
				/>
				<GearState state={current.gear.state} />
			{/if}
		</div>
		{#if current.gearId && !current.gone}
			<p class="actions">
				<Button href={gearHref(current.gearId)} variant="secondary" icon="arrow-right">
					Open gear card
				</Button>
			</p>
		{:else if current.gone}
			<p class="note">This item has been retired from the gear list. Ask a leader.</p>
		{/if}

		<h3>Gets signal from</h3>
		{#if currentRow.from.length}
			<ul class="ui-list">
				{#each currentRow.from as n (n.lineId)}
					<ListRow
						title={n.name}
						meta={lineWords(n.kind, n.label)}
						size="dense"
						onclick={() => choose(n.boxId)}
					/>
				{/each}
			</ul>
		{:else}
			<p class="note">Nothing feeds this box on the map.</p>
		{/if}

		<h3>Sends signal to</h3>
		{#if currentRow.to.length}
			<ul class="ui-list">
				{#each currentRow.to as n (n.lineId)}
					<ListRow
						title={n.name}
						meta={lineWords(n.kind, n.label)}
						size="dense"
						onclick={() => choose(n.boxId)}
					/>
				{/each}
			</ul>
		{:else}
			<p class="note">This box sends nothing on the map.</p>
		{/if}
	{/if}
</Sheet>

<style>
	.viewer {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3) var(--s-5);
	}
	.zoom {
		display: flex;
		gap: var(--s-2);
	}
	.key {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-4);
		margin: 0;
		padding: 0;
		list-style: none;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.key li {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
	}
	.frame {
		overflow: auto;
		max-height: min(70dvh, 46rem);
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf2);
	}
	svg {
		display: block;
	}
	.line path {
		stroke: var(--ink2);
	}
	.arrow {
		fill: var(--ink2);
	}
	.line-label {
		fill: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		paint-order: stroke;
		stroke: var(--sf2);
		stroke-width: 5;
		stroke-linejoin: round;
	}
	.box {
		cursor: pointer;
		outline: none;
		transition:
			transform var(--dur-2) var(--ease-out),
			opacity var(--dur-2) var(--ease-out);
	}
	.face {
		fill: var(--sf);
		stroke: var(--ln);
		stroke-width: 2;
		transition: stroke var(--dur-2) var(--ease-out);
	}
	.plain .face {
		fill: var(--sf2);
	}
	.box:hover .face {
		stroke: var(--ink2);
	}
	.box:focus-visible .face {
		stroke: var(--acc);
		stroke-width: 4;
	}
	.box.picked .face {
		stroke: var(--ink);
		stroke-width: 3;
	}
	.icon path,
	.lamp path {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.name {
		fill: var(--ink);
		font-size: var(--t-md);
		font-weight: var(--w-semi);
	}
	.lamp {
		color: var(--warn);
	}
	.lamp.out {
		color: var(--ink);
	}
	.lamp text {
		fill: currentColor;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-4);
	}
	.actions {
		margin: var(--s-4) 0;
	}
	h3 {
		margin: var(--s-5) 0 var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.note,
	.none {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.none {
		padding: var(--s-4) var(--card-pad);
	}
	@media (prefers-reduced-motion: reduce) {
		.box,
		.face {
			transition: none;
		}
	}
</style>
