<script lang="ts">
	// The booth map viewer (docs/BOOTH-MAP-PLAN.md): the picture, a zoom bar, the line key and the
	// text version below it. The picture is plain SVG; a box is a button (tap or Enter opens its
	// sheet). The text version lists every box and what it connects to, so a phone never needs the
	// picture: tap a row, then follow "Gets signal from" and "Sends signal to". "Show the path"
	// lights everything upstream and downstream of the picked box. "Today / With plans" shows what is
	// installed, or also what is planned and retiring.
	import { untrack } from 'svelte';
	import { Button, Card, Field, ListRow, Sheet } from '#lib/components/ui/index.js';
	import {
		boxName,
		cableWords,
		lineWords,
		STATUS_WORD,
		textVersion,
		traceOf,
		viewAs,
		type Neighbour,
		type ViewBox,
		type ViewMap
	} from '#lib/gear-map.js';
	import { GEAR_KIND_WORDS, gearHref, jobWords } from '#lib/gear.js';
	import type { GearPhoto } from '#lib/server/gear.js';
	import GearState from './GearState.svelte';
	import GearTile from './GearTile.svelte';
	import MapCanvas from './MapCanvas.svelte';
	import SuggestChange from './SuggestChange.svelte';

	let {
		map,
		photos = {},
		pick = '',
		trace = '',
		plans = [],
		plan = '',
		canSuggest = false,
		suggestProblem = null
	}: {
		map: ViewMap;
		/** Library photos by the `media:<id>` a gear item holds. */
		photos?: Record<string, GearPhoto>;
		/** A box to open when the page loads (`?pick=`). */
		pick?: string;
		/** A box to trace when the page loads (`?trace=`). */
		trace?: string;
		/** Open plans for this map, for the picker under "With plans". */
		plans?: { id: string; name: string; stage: string }[];
		/** A plan to light when the page loads (`?plan=`). */
		plan?: string;
		canSuggest?: boolean;
		suggestProblem?: string | null;
	} = $props();

	const hasPlans = $derived(
		map.boxes.some((b) => b.status !== 'installed') ||
			map.lines.some((l) => l.status !== 'installed')
	);
	const startPlan = untrack(() => (plans.some((p) => p.id === plan) ? plan : ''));
	let mode = $state<'today' | 'plans'>(startPlan ? 'plans' : 'today');
	let planId = $state(startPlan);
	const shown = $derived(viewAs(map, mode, planId));

	const first = untrack(() => (trace && map.boxes.some((b) => b.id === trace) ? trace : ''));
	let picked = $state<string | null>(
		untrack(() => first || (map.boxes.some((b) => b.id === pick) ? pick : null) || null)
	);
	let tracing = $state<string | null>(first || null);
	let sheetOpen = $state(untrack(() => !!picked && !first));
	let suggestOpen = $state(false);
	let suggestPart = $state('');

	const byId = $derived(new Map(shown.boxes.map((b) => [b.id, b])));
	const rows = $derived(textVersion(shown));
	const current = $derived(picked ? (byId.get(picked) ?? null) : null);
	const currentRow = $derived(rows.find((r) => r.box.id === picked) ?? null);
	const lit = $derived(tracing && byId.has(tracing) ? traceOf(shown, tracing) : null);
	const tracedBox = $derived(tracing ? (byId.get(tracing) ?? null) : null);

	function choose(id: string) {
		picked = id;
		sheetOpen = true;
	}
	function showPath(id: string) {
		tracing = id;
		sheetOpen = false;
	}
	function suggestAbout(part: string) {
		suggestPart = part;
		sheetOpen = false;
		suggestOpen = true;
	}

	const kindWords = (b: ViewBox) => (b.gear ? GEAR_KIND_WORDS[b.gear.kind] : 'Label');
	const lampWords = (b: ViewBox) =>
		b.gear && b.gear.state !== 'working'
			? b.gear.state === 'out'
				? 'Out of action'
				: 'Watch it'
			: null;
	const faultWords = (b: ViewBox) =>
		b.faults ? `${b.faults} open ${b.faults === 1 ? 'fault' : 'faults'}` : null;
	/** "Audio, Ch 1-16 · Out 2 to In 3 · white tag" */
	const cable = (n: Neighbour) =>
		[
			STATUS_WORD[n.status] || null,
			lineWords(n.kind, n.label),
			n.port || n.otherPort ? [n.port, n.otherPort].filter(Boolean).join(' to ') : null,
			n.tag || null
		]
			.filter(Boolean)
			.join(' · ');
	void cableWords;
</script>

<div class="viewer">
	{#if hasPlans || tracedBox || plans.length}
		<div class="tools">
			{#if hasPlans || plans.length}
				<div class="seg" role="group" aria-label="Which map to show">
					<Button
						variant={mode === 'today' ? 'primary' : 'secondary'}
						size="sm"
						aria-pressed={mode === 'today'}
						onclick={() => (mode = 'today')}
					>
						Today
					</Button>
					<Button
						variant={mode === 'plans' ? 'primary' : 'secondary'}
						size="sm"
						aria-pressed={mode === 'plans'}
						onclick={() => (mode = 'plans')}
					>
						With plans
					</Button>
				</div>
			{/if}
			{#if mode === 'plans' && plans.length > 1}
				<Field
					label="Which plan"
					id="map-plan"
					type="select"
					options={[
						{ value: '', label: 'All plans' },
						...plans.map((p) => ({ value: p.id, label: p.name }))
					]}
					bind:value={planId}
				/>
			{/if}
			{#if tracedBox}
				<p class="tracing" role="status">
					Path through <strong>{boxName(tracedBox)}</strong>
					<Button variant="quiet" size="sm" onclick={() => (tracing = null)}>Clear the path</Button>
				</p>
			{/if}
		</div>
	{/if}
	<MapCanvas map={shown} {picked} {lit} {photos} onpick={choose} />

	<Card title="Text version" tour="map-text" figure={shown.boxes.length} pad="flush">
		{#if rows.length}
			<ul class="ui-list">
				{#each rows as r (r.box.id)}
					<ListRow
						title={boxName(r.box)}
						facts={[
							r.box.gone ? 'Retired item' : kindWords(r.box),
							STATUS_WORD[r.box.status] || null,
							lampWords(r.box),
							faultWords(r.box),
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

	{#if canSuggest}
		<p class="suggest">
			<Button variant="quiet" onclick={() => suggestAbout('')}>Suggest a change</Button>
		</p>
	{/if}
</div>

<Sheet
	bind:open={sheetOpen}
	title={current ? boxName(current) : ''}
	subtitle={current
		? [
				current.gone ? 'Retired item' : kindWords(current),
				current.gear ? jobWords(current.gear.job) : null,
				STATUS_WORD[current.status] || null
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
				<div class="states">
					<GearState state={current.gear.state} />
					{#if faultWords(current)}<span class="fault">{faultWords(current)}</span>{/if}
				</div>
			{/if}
		</div>
		<p class="actions">
			<Button onclick={() => showPath(current.id)} icon="route">Show the path</Button>
			{#if current.gearId && !current.gone}
				<Button href={gearHref(current.gearId)} variant="secondary" icon="arrow-right">
					Open gear card
				</Button>
			{/if}
			{#if canSuggest}
				<Button variant="quiet" onclick={() => suggestAbout(current.id)}>Suggest a change</Button>
			{/if}
		</p>
		{#if current.gone}
			<p class="note">This item has been retired from the gear list. Ask a leader.</p>
		{/if}

		<h3>Gets signal from</h3>
		{#if currentRow.from.length}
			<ul class="ui-list">
				{#each currentRow.from as n (n.lineId)}
					<ListRow title={n.name} meta={cable(n)} size="dense" onclick={() => choose(n.boxId)} />
				{/each}
			</ul>
		{:else}
			<p class="note">Nothing feeds this box on the map.</p>
		{/if}

		<h3>Sends signal to</h3>
		{#if currentRow.to.length}
			<ul class="ui-list">
				{#each currentRow.to as n (n.lineId)}
					<ListRow title={n.name} meta={cable(n)} size="dense" onclick={() => choose(n.boxId)} />
				{/each}
			</ul>
		{:else}
			<p class="note">This box sends nothing on the map.</p>
		{/if}
	{/if}
</Sheet>

<SuggestChange
	bind:open={suggestOpen}
	bind:part={suggestPart}
	boxes={map.boxes}
	lines={map.lines}
	problem={suggestProblem}
/>

<style>
	.viewer {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
	}
	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3) var(--s-5);
	}
	.seg {
		display: flex;
		gap: var(--s-2);
	}
	.tracing {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.tracing strong {
		color: var(--ink);
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-4);
	}
	.states {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.fault {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin: var(--s-4) 0;
	}
	.suggest {
		margin: 0;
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
