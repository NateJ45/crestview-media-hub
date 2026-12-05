<script lang="ts">
	// The booth map viewer (docs/BOOTH-MAP-PLAN.md): the picture, a zoom bar, the line key and the
	// text version below it. The picture is plain SVG; a box is a button (tap or Enter opens its
	// sheet). The text version lists every box and what it connects to, so a phone never needs the
	// picture: tap a row, then follow "Gets signal from" and "Sends signal to".
	import { untrack } from 'svelte';
	import { Button, Card, ListRow, Sheet } from '#lib/components/ui/index.js';
	import { boxName, lineWords, textVersion, type ViewBox, type ViewMap } from '#lib/gear-map.js';
	import { GEAR_KIND_WORDS, gearHref, jobWords } from '#lib/gear.js';
	import type { GearPhoto } from '#lib/server/gear.js';
	import GearState from './GearState.svelte';
	import GearTile from './GearTile.svelte';
	import MapCanvas from './MapCanvas.svelte';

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
	const byId = $derived(new Map(map.boxes.map((b) => [b.id, b])));
	const rows = $derived(textVersion(map));
	const current = $derived(picked ? (byId.get(picked) ?? null) : null);
	const currentRow = $derived(rows.find((r) => r.box.id === picked) ?? null);

	function choose(id: string) {
		picked = id;
		sheetOpen = true;
	}

	const kindWords = (b: ViewBox) => (b.gear ? GEAR_KIND_WORDS[b.gear.kind] : 'Label');
</script>

<div class="viewer">
	<MapCanvas {map} {picked} onpick={choose} />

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
</style>
