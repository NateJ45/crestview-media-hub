<script lang="ts">
	// The booth map viewer (docs/BOOTH-MAP-PLAN.md, docs/DESIGN.md "Booth map"): the picture fills
	// the panel (`MapShell`), and an inspector beside it (a bottom sheet below 1024px) shows the
	// picked box or cable. The picture is plain SVG; a box is a button (tap or Enter picks it).
	// With nothing picked the inspector is the text version: every box and what it connects to,
	// so a phone never needs the picture: tap a row, then follow "Gets signal from" and "Sends
	// signal to". "Show the path" lights everything upstream and downstream of the picked box.
	// "Today / With plans" shows what is installed, or also what is planned and retiring.
	import { untrack } from 'svelte';
	import { Button, Field, ListRow } from '#lib/components/ui/index.js';
	import {
		boxName,
		cableWords,
		faultChecklist,
		LINE_KIND_INFO,
		lineWords,
		socketFor,
		socketsOf,
		STATUS_WORD,
		textVersion,
		traceOf,
		viewAs,
		type GearPort,
		type Neighbour,
		type ViewBox,
		type ViewMap
	} from '#lib/gear-map.js';
	import { portSummary } from '#lib/gear-ports.js';
	import { GEAR_KIND_WORDS, gearHref, jobWords } from '#lib/gear.js';
	import type { GearPhoto } from '#lib/server/gear.js';
	import Icon from '../Icon.svelte';
	import GearState from './GearState.svelte';
	import GearTile from './GearTile.svelte';
	import MapCanvas from './MapCanvas.svelte';
	import MapSection from './MapSection.svelte';
	import MapShell from './MapShell.svelte';
	import SuggestChange from './SuggestChange.svelte';

	let {
		map,
		photos = {},
		ports = {},
		pick = '',
		trace = '',
		plans = [],
		plan = '',
		cards = {},
		canSuggest = false,
		suggestProblem = null
	}: {
		map: ViewMap;
		/** Library photos by the `media:<id>` a gear item holds. */
		photos?: Record<string, GearPhoto>;
		/** Each gear item's ports by gear id (boxes show them; the text version lists them). */
		ports?: Record<string, GearPort[]>;
		/** A box to open when the page loads (`?pick=`). */
		pick?: string;
		/** A box to trace when the page loads (`?trace=`). */
		trace?: string;
		/** Open plans for this map, for the picker under "With plans". */
		plans?: { id: string; name: string; stage: string }[];
		/** A plan to light when the page loads (`?plan=`). */
		plan?: string;
		/** The first help card that names each gear item, by gear id ("Find the fault" links them). */
		cards?: Record<string, { slug: string; title: string }>;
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
	// A trace link shows the path with nothing picked; a pick link opens that box.
	let picked = $state<string | null>(
		untrack(() => (first ? null : map.boxes.some((b) => b.id === pick) ? pick : null))
	);
	let pickedLine = $state<string | null>(null);
	let tracing = $state<string | null>(first || null);
	let open = $state(true);
	let suggestOpen = $state(false);
	let suggestPart = $state('');

	const byId = $derived(new Map(shown.boxes.map((b) => [b.id, b])));
	const rows = $derived(textVersion(shown));
	const current = $derived(picked ? (byId.get(picked) ?? null) : null);
	const portsOf = (b: { gearId: string }): GearPort[] => (b.gearId ? (ports[b.gearId] ?? []) : []);
	/** The picked box's ports, each with the cable plugged into it when a line names it. */
	const currentPorts = $derived.by(() => {
		if (!current) return [];
		const socks = socketsOf(portsOf(current));
		return socks.map((k) => {
			const out = k.port.dir === 'out';
			const l = shown.lines.find(
				(x) =>
					(x.from === current.id && socketFor(socks, x.fromPort, 'from') === k) ||
					(x.to === current.id && socketFor(socks, x.toPort, 'to') === k)
			);
			const other = l ? byId.get(l.from === current.id ? l.to : l.from) : null;
			return {
				id: k.port.id,
				title: k.port.name,
				meta: [
					k.port.dir === 'both' ? 'In and out' : out ? 'Out' : 'In',
					LINE_KIND_INFO[k.port.kind].word,
					other ? `${out ? 'to' : 'from'} ${boxName(other)}` : 'free'
				].join(', ')
			};
		});
	});
	const currentRow = $derived(rows.find((r) => r.box.id === picked) ?? null);
	const line = $derived(pickedLine ? (shown.lines.find((l) => l.id === pickedLine) ?? null) : null);
	const lineEnds = $derived(
		line ? { from: byId.get(line.from) ?? null, to: byId.get(line.to) ?? null } : null
	);
	const lit = $derived(tracing && byId.has(tracing) ? traceOf(shown, tracing) : null);
	const tracedBox = $derived(tracing ? (byId.get(tracing) ?? null) : null);

	// "Find the fault": pick the box that should have signal and has none, and the map lights what
	// feeds it with a numbered check list, nearest first (`faultChecklist`: installed parts only).
	let finding = $state(false);
	let faultId = $state('');
	const today = $derived(viewAs(map, 'today'));
	const fault = $derived(
		finding && faultId && today.boxes.some((b) => b.id === faultId)
			? faultChecklist(map, faultId, cards)
			: null
	);
	const faultLit = $derived(
		fault
			? {
					boxes: new Set(fault.hops.map((h) => h.boxId)),
					lines: new Set(fault.hops.flatMap((h) => (h.cable ? [h.cable.lineId] : []))),
					upstream: new Set(fault.hops.slice(1).map((h) => h.boxId)),
					downstream: new Set<string>()
				}
			: null
	);
	function startFinding() {
		finding = true;
		clear();
		tracing = null;
	}
	function stopFinding() {
		finding = false;
		faultId = '';
	}

	function choose(id: string) {
		if (finding) {
			faultId = id;
			return;
		}
		picked = id;
		pickedLine = null;
	}
	function chooseLine(id: string) {
		pickedLine = id;
		picked = null;
	}
	function clear() {
		picked = null;
		pickedLine = null;
	}
	function showPath(id: string) {
		tracing = id;
		clear();
	}
	function suggestAbout(part: string) {
		suggestPart = part;
		clear();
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
			lineWords(n.kind, n.label, n.channels),
			n.display === 'jump' ? 'shown as jump tags' : null,
			n.port || n.otherPort ? [n.port, n.otherPort].filter(Boolean).join(' to ') : null,
			n.tag || null
		]
			.filter(Boolean)
			.join(' · ');

	const detailTitle = $derived(
		current ? boxName(current) : line ? `${LINE_KIND_INFO[line.kind].word} cable` : ''
	);
	const detailSubtitle = $derived(
		current
			? [
					current.gone ? 'Retired item' : kindWords(current),
					current.gear ? jobWords(current.gear.job) : null,
					STATUS_WORD[current.status] || null
				]
					.filter(Boolean)
					.join(' · ')
			: line
				? [STATUS_WORD[line.status] || null, line.label || null].filter(Boolean).join(' · ')
				: ''
	);
</script>

<MapShell
	bind:open
	picked={!!current || !!line}
	label="Map details"
	homeTitle="On this map"
	{detailTitle}
	{detailSubtitle}
	narrow="sheet"
	onclear={clear}
	tools={hasPlans || tracedBox || plans.length || map.lines.length ? tools : undefined}
>
	{#snippet stage(wide: boolean)}
		<MapCanvas
			map={shown}
			picked={finding ? faultId || null : picked}
			{pickedLine}
			lit={faultLit ?? lit}
			{photos}
			{ports}
			fill={wide}
			onpick={choose}
			onlinepick={chooseLine}
		/>
	{/snippet}

	{#snippet home()}
		{#if finding}
			<MapSection title="Find the fault" figure={fault?.hops.length}>
				{#if fault}
					<p class="note">
						Check these in order, starting at {fault.hops[0].name}. Each cable is listed before the
						box it plugs into.
					</p>
					<ol class="hops">
						{#each fault.hops as h (h.boxId)}
							<li>
								{#if h.cable}
									<p class="hop-cable">
										<span class="hop-n">Cable</span>
										{lineWords(h.cable.kind, h.cable.label, h.cable.channels)}
										{#if h.cable.port || h.cable.otherPort}
											· {[h.cable.port, h.cable.otherPort].filter(Boolean).join(' to ')}
										{/if}
										{#if h.cable.tag}· {h.cable.tag}{/if}
										· from {h.name} to {h.cable.feeds}
									</p>
								{/if}
								<p class="hop-box">
									<span class="hop-n">{h.step}</span>
									<strong>{h.name}</strong>
									{#if h.state}<GearState state={h.state} quiet />{/if}
									{#if h.faults}
										<span class="fault">{h.faults} open {h.faults === 1 ? 'fault' : 'faults'}</span>
									{/if}
								</p>
								{#if h.card}
									<p class="hop-act">
										<Button
											href={'/my/help?card=' + h.card.slug}
											variant="quiet"
											size="sm"
											icon="help"
										>
											Show the card
										</Button>
									</p>
								{/if}
							</li>
						{/each}
					</ol>
					{#if fault.sources.length}
						<p class="note">
							Nothing on the map feeds {fault.sources.length === 1 ? 'this box' : 'these boxes'}:
							the signal starts there.
						</p>
					{/if}
				{:else}
					<p class="note">
						Pick the box that should have signal and does not, from the list above or by tapping it
						on the map.
					</p>
				{/if}
			</MapSection>
		{/if}
		<MapSection title="Text version" figure={shown.boxes.length} flush tour="map-text">
			{#if rows.length}
				<ul class="ui-list">
					{#each rows as r (r.box.id)}
						<ListRow
							title={boxName(r.box)}
							facts={[
								lampWords(r.box) ?? faultWords(r.box) ?? (STATUS_WORD[r.box.status] || null),
								`${r.from.length} in, ${r.to.length} out`,
								portsOf(r.box).length ? `ports: ${portSummary(portsOf(r.box))}` : null
							]}
							size="dense"
							onclick={() => choose(r.box.id)}
						>
							{#snippet leading()}
								{#if r.box.gear}
									<GearTile
										kind={r.box.gear.kind}
										job={r.box.gear.job}
										size={32}
										photo={photos[r.box.gear.photo] ?? null}
									/>
								{:else}
									<!-- A label box: the same width, so every name starts on one line. -->
									<span class="plain"><Icon name="pushpin" size={16} /></span>
								{/if}
							{/snippet}
						</ListRow>
					{/each}
				</ul>
			{:else}
				<p class="note pad">Nothing is on this map yet.</p>
			{/if}
		</MapSection>
		{#if canSuggest}
			<MapSection title="Something not right?">
				<p class="note">Tell the leaders what should change on this map.</p>
				<Button variant="secondary" onclick={() => suggestAbout('')}>Suggest a change</Button>
			</MapSection>
		{/if}
	{/snippet}

	{#snippet detail()}
		{#if current && currentRow}
			<div class="top">
				{#if current.gear}
					<div class="head">
						<GearTile
							kind={current.gear.kind}
							job={current.gear.job}
							size={56}
							photo={photos[current.gear.photo] ?? null}
						/>
						<div class="states">
							<GearState state={current.gear.state} />
							{#if faultWords(current)}<span class="fault">{faultWords(current)}</span>{/if}
						</div>
					</div>
				{/if}
				{#if current.gone}
					<p class="note">This item has been retired from the gear list. Ask a leader.</p>
				{/if}
				<p class="actions">
					<Button onclick={() => showPath(current.id)} icon="route">Show the path</Button>
					{#if current.gearId && !current.gone}
						<Button href={gearHref(current.gearId)} variant="secondary" icon="arrow-right">
							Open gear card
						</Button>
					{/if}
					{#if canSuggest}
						<Button variant="quiet" onclick={() => suggestAbout(current.id)}>
							Suggest a change
						</Button>
					{/if}
				</p>
			</div>
			<MapSection title="Gets signal from" figure={currentRow.from.length} flush>
				{#if currentRow.from.length}
					<ul class="ui-list">
						{#each currentRow.from as n (n.lineId)}
							<ListRow
								title={n.name}
								meta={cable(n)}
								size="dense"
								onclick={() => choose(n.boxId)}
							/>
						{/each}
					</ul>
				{:else}
					<p class="note pad">Nothing feeds this box on the map.</p>
				{/if}
			</MapSection>
			{#if currentPorts.length}
				<MapSection title="Ports" figure={currentPorts.length} flush>
					<ul class="ui-list">
						{#each currentPorts as p (p.id)}
							<ListRow title={p.title} meta={p.meta} size="dense" />
						{/each}
					</ul>
				</MapSection>
			{/if}
			<MapSection title="Sends signal to" figure={currentRow.to.length} flush>
				{#if currentRow.to.length}
					<ul class="ui-list">
						{#each currentRow.to as n (n.lineId)}
							<ListRow
								title={n.name}
								meta={cable(n)}
								size="dense"
								onclick={() => choose(n.boxId)}
							/>
						{/each}
					</ul>
				{:else}
					<p class="note pad">This box sends nothing on the map.</p>
				{/if}
			</MapSection>
		{:else if line && lineEnds}
			<div class="top">
				<p class="sentence">
					{cableWords(
						line,
						lineEnds.from ? boxName(lineEnds.from) : 'A box that is gone',
						lineEnds.to ? boxName(lineEnds.to) : 'a box that is gone'
					)}
				</p>
				{#if canSuggest}
					<p class="actions">
						<Button variant="quiet" onclick={() => suggestAbout(line.id)}>Suggest a change</Button>
					</p>
				{/if}
			</div>
			<MapSection title="The cable">
				<dl class="facts">
					<div>
						<dt>Type</dt>
						<dd>{LINE_KIND_INFO[line.kind].word}</dd>
					</div>
					{#if line.label}
						<div>
							<dt>Label</dt>
							<dd>{line.label}</dd>
						</div>
					{/if}
					{#if (line.channels ?? 1) > 1}
						<div>
							<dt>Channels</dt>
							<dd>{line.channels}</dd>
						</div>
					{/if}
					{#if line.fromPort}
						<div>
							<dt>Leaves from</dt>
							<dd>{line.fromPort}</dd>
						</div>
					{/if}
					{#if line.toPort}
						<div>
							<dt>Plugs into</dt>
							<dd>{line.toPort}</dd>
						</div>
					{/if}
					{#if line.tag}
						<div>
							<dt>Cable tag</dt>
							<dd>{line.tag}</dd>
						</div>
					{/if}
				</dl>
			</MapSection>
			<MapSection title="Its two ends" flush>
				<ul class="ui-list">
					{#if lineEnds.from}
						<ListRow
							title={boxName(lineEnds.from)}
							meta="From"
							size="dense"
							onclick={() => choose(line.from)}
						/>
					{/if}
					{#if lineEnds.to}
						<ListRow
							title={boxName(lineEnds.to)}
							meta="To"
							size="dense"
							onclick={() => choose(line.to)}
						/>
					{/if}
				</ul>
			</MapSection>
		{/if}
	{/snippet}
</MapShell>

{#snippet tools()}
	{#if map.lines.length}
		{#if finding}
			<div class="finder">
				<Field
					label="Which box has no signal?"
					id="map-fault"
					type="select"
					options={[
						{ value: '', label: 'Pick a box' },
						...today.boxes.map((b) => ({ value: b.id, label: boxName(b) }))
					]}
					bind:value={faultId}
				/>
				<Button variant="quiet" size="sm" onclick={stopFinding}>Stop finding</Button>
			</div>
		{:else}
			<Button variant="secondary" size="sm" onclick={startFinding} icon="search">
				Find the fault
			</Button>
		{/if}
	{/if}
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
{/snippet}

<SuggestChange
	bind:open={suggestOpen}
	bind:part={suggestPart}
	boxes={map.boxes}
	lines={map.lines}
	problem={suggestProblem}
/>

<style>
	.plain {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: var(--s-8);
		height: var(--s-8);
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink3);
	}
	.finder {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--s-2) var(--s-3);
	}
	.hops {
		display: grid;
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.hops li {
		display: grid;
		gap: var(--s-1);
	}
	.hop-cable,
	.hop-box,
	.hop-act {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.hop-cable {
		color: var(--ink2);
		font-size: var(--t-sm);
		padding-inline-start: var(--s-6);
	}
	.hop-box {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
	}
	.hop-act {
		padding-inline-start: var(--s-6);
	}
	.hop-n {
		font-weight: var(--w-semi);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.seg {
		display: flex;
		gap: var(--s-2);
	}
	.tracing {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-3);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.tracing strong {
		color: var(--ink);
	}
	.top {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding: var(--s-4);
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.states {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-1);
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
		margin: 0;
	}
	.sentence {
		margin: 0;
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.note {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.note.pad {
		padding: var(--s-2) var(--s-4);
	}
	.facts {
		display: grid;
		gap: var(--s-2);
		margin: 0;
	}
	.facts div {
		display: grid;
		grid-template-columns: 7rem minmax(0, 1fr);
		gap: var(--s-3);
		font-size: var(--t-sm);
	}
	dt {
		color: var(--ink2);
	}
	dd {
		margin: 0;
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
</style>
