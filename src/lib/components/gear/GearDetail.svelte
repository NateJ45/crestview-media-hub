<script lang="ts">
	// One item's page body (docs/DESIGN.md "Gear item"), in the order someone holding the thing
	// needs it: how it is doing (the lead card: the state lamp large with one sentence, then open
	// faults and the next upkeep as two readouts), what to do about it (Show on the map, with the
	// "If this is out" line), then the details: what it is, its open faults, and one card of help
	// cards, guides and manuals that only draws the groups it has. With no card or guide linked to
	// the item, the ones for its job or room stand in, and say so.
	import type { Snippet } from 'svelte';
	import { slide } from 'svelte/transition';
	import { Button, Card, EmptyState, ListRow } from '#lib/components/ui/index.js';
	import { faultWhen, FAULT_STATE_WORDS, type FaultState } from '#lib/faults.js';
	import {
		GEAR_KIND_WORDS,
		GEAR_LINK_WORDS,
		gearPath,
		jobWords,
		manualFirst,
		panelHref,
		type GearItem
	} from '#lib/gear.js';
	import { mapHref, walkHref } from '#lib/gear-map.js';
	import { everyWords, upkeepHref, upkeepWords, type UpkeepUnit } from '#lib/gear-upkeep.js';
	import { prefersReducedMotion } from '#lib/motion.js';
	import Icon from '../Icon.svelte';
	import GearState from './GearState.svelte';
	import GearTile from './GearTile.svelte';
	import type { GearPhoto } from '#lib/server/gear.js';
	import DocRows from '../library/DocRows.svelte';
	import type { LibraryCard } from '#lib/library.js';
	import { LINE_KIND_INFO, type GearPort } from '#lib/gear-map.js';
	import { portSummary } from '#lib/gear-ports.js';

	let {
		item,
		guides,
		faults,
		cards,
		documents = [],
		photo = null,
		nearby = { cards: false, guides: false },
		maps = [],
		impact = [],
		upkeep = [],
		ports = [],
		today,
		actions
	}: {
		/** Drawn right under the lead card: the item's own action panel (the kit bag). */
		actions?: Snippet;
		/** Whether the cards or guides shown are for its job or room rather than linked to it. */
		nearby?: { cards: boolean; guides: boolean };
		item: GearItem;
		guides: { slug: string; title: string }[];
		faults: {
			id: string;
			what: string;
			happenedAt: string;
			state: FaultState;
			stopping: boolean;
		}[];
		cards: { slug: string; title: string }[];
		/** Library documents that name this item. */
		documents?: LibraryCard[];
		/** The item's library photo, when it has one. */
		photo?: GearPhoto | null;
		/** The booth maps this item is on. */
		maps?: { id: string; name: string; boxId: string }[];
		/** "If this is out": what loses signal, one line per map. */
		impact?: { mapId: string; mapName: string; line: string }[];
		/** Its upkeep jobs, soonest first. */
		upkeep?: { id: string; what: string; everyN: number; everyUnit: UpkeepUnit; nextDue: string }[];
		/** Its sockets (name, way and kind), in the order a leader set. */
		ports?: GearPort[];
		/** The church's today (yyyy-MM-dd). */
		today: string;
	} = $props();

	const sentence = $derived(
		item.state === 'out'
			? 'Do not rely on this today. Ask a leader what to use instead.'
			: item.state === 'watch'
				? 'Check this one carefully before the service.'
				: faults.length
					? 'It works, with something reported on it. Read the open faults before you rely on it.'
					: 'Nothing is reported on it.'
	);
	const next = $derived(upkeep[0]);
	const help = $derived(cards.length + guides.length + documents.length);
	const learn = $derived(manualFirst(item.links));
</script>

<div class="dash">
	<Card class="s-12 state {item.state}" label="How it is doing" elevation="lifted">
		<div class="lead">
			<GearTile kind={item.kind} job={item.job} size={photo ? 96 : 64} {photo} />
			<div class="now">
				<GearState state={item.state} size="lg" />
				<p class="sentence">{sentence}</p>
				<p class="where">
					{GEAR_KIND_WORDS[item.kind]} · {jobWords(item.job)} · {item.room || 'No room set'}
				</p>
			</div>
			<dl class="readouts">
				<div>
					<dt>Open faults</dt>
					<dd class:quiet={!faults.length}>{faults.length || 'None'}</dd>
				</div>
				<div>
					<dt>Next upkeep</dt>
					{#if next}
						<dd>
							<a href={upkeepHref}>{upkeepWords(next.nextDue, today)}</a>
							<span class="sub">{next.what}</span>
						</dd>
					{:else}
						<dd class="quiet">None set</dd>
					{/if}
				</div>
			</dl>
		</div>
		{#if maps.length}
			<div class="acts">
				<p class="buttons">
					{#each maps as m (m.id)}
						<Button variant="secondary" icon="route" href="{mapHref(m.id)}?pick={m.boxId}">
							Show on the map{maps.length > 1 ? `: ${m.name}` : ''}
						</Button>
						<Button variant="secondary" icon="arrow-right" href={walkHref(m.id, m.boxId)}>
							Follow its signal{maps.length > 1 ? `: ${m.name}` : ''}
						</Button>
					{/each}
				</p>
				{#each impact as i (i.mapId)}
					<p class="impact">
						{#if impact.length > 1}<strong>{i.mapName}.</strong>{/if}
						{i.line}
					</p>
				{/each}
			</div>
		{/if}
	</Card>

	{#if actions}<div class="s-12">{@render actions()}</div>{/if}

	<Card class="s-7 m-12" title="What it is for">
		<p class="purpose">{item.purpose || 'A leader has not written this yet.'}</p>
		{#if upkeep.length}
			<ul class="upkeep">
				{#each upkeep as u (u.id)}
					<li>
						<Icon name="wrench" size={16} />
						<span>{u.what} <span class="every">· {everyWords(u.everyN, u.everyUnit)}</span></span>
					</li>
				{/each}
			</ul>
		{/if}
		<!-- The printed code beside the scannable one: typed when a scan fails. -->
		<p class="code">Sticker code: <strong>{gearPath(item.id).slice(1)}</strong></p>
	</Card>

	<Card
		class="s-5 m-12"
		title="Open faults"
		figure={faults.length ? faults.length : undefined}
		figureTone="warn"
		pad={faults.length ? 'flush' : 'md'}
	>
		{#if faults.length === 0}
			<EmptyState title="Nothing reported" icon="check" compact>
				If something is wrong with it, report a fault.
			</EmptyState>
		{:else}
			<ul class="ui-list">
				{#each faults as f (f.id)}
					<li class="wrap" transition:slide={{ duration: prefersReducedMotion() ? 0 : 200 }}>
						<span class="what">{f.what}</span>
						<span class="when">
							{faultWhen(f.happenedAt)} · {FAULT_STATE_WORDS[f.state]}{f.stopping
								? ' · stopping someone'
								: ''}
						</span>
					</li>
				{/each}
			</ul>
		{/if}
	</Card>

	{#if learn.length || item.panel}
		<Card class="s-12" title="Learn this kit" pad={learn.length ? 'flush' : 'md'}>
			{#if learn.length}
				<ul class="ui-list">
					{#each learn as l (l.url)}
						<ListRow title={l.label} meta={GEAR_LINK_WORDS[l.kind]} href={l.url}>
							{#snippet leading()}<Icon name="external" size={20} />{/snippet}
						</ListRow>
					{/each}
				</ul>
			{/if}
			{#if item.panel}
				<p class="panel">
					<Button variant="secondary" icon="bulb" href={panelHref(item.panel)}>
						Learn the controls
					</Button>
				</p>
			{/if}
		</Card>
	{/if}

	{#if ports.length}
		<Card class="s-12" title="Ports" figure={portSummary(ports)}>
			<div class="ports">
				{#each [['In', ports.filter((p) => p.dir !== 'out')], ['Out', ports.filter((p) => p.dir !== 'in')]] as const as [word, list] (word)}
					{#if list.length}
						<section>
							<h3>{word}</h3>
							<ul>
								{#each list as p (p.id)}
									<li>
										<span>{p.name}</span>
										<span class="kind">
											{LINE_KIND_INFO[p.kind].word}{p.dir === 'both' ? ', in and out' : ''}
										</span>
									</li>
								{/each}
							</ul>
						</section>
					{/if}
				{/each}
			</div>
		</Card>
	{/if}

	<Card class="s-12" title="Help, guides and manuals" pad={help ? 'flush' : 'line'}>
		{#if help}
			<div class="groups">
				{#if cards.length}
					<section>
						<h3>{nearby.cards ? `${jobWords(item.job)} help cards` : 'If something is wrong'}</h3>
						<ul class="ui-list">
							{#each cards as c (c.slug)}
								<ListRow title={c.title} href="/my/help?card={c.slug}">
									{#snippet leading()}<Icon name="bulb" size={20} />{/snippet}
								</ListRow>
							{/each}
						</ul>
					</section>
				{/if}
				{#if guides.length}
					<section>
						<h3>{nearby.guides ? `${jobWords(item.job)} guides` : 'Guides'}</h3>
						<ul class="ui-list">
							{#each guides as g (g.slug)}
								<ListRow title={g.title} href="/wiki/{g.slug}">
									{#snippet leading()}<Icon name="book" size={20} />{/snippet}
								</ListRow>
							{/each}
						</ul>
					</section>
				{/if}
				{#if documents.length}
					<section>
						<h3>Manual and documents</h3>
						<DocRows docs={documents} />
						<p class="record">
							<a href="/wiki/library/record?gear={item.id}">Record of changes</a>
						</p>
					</section>
				{/if}
			</div>
		{:else}
			No help card, guide or manual names this item yet. A leader links them under Setup.
		{/if}
	</Card>
</div>

<style>
	.ports {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
		gap: var(--s-4);
	}
	.ports h3 {
		margin: 0 0 var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--tx2);
	}
	.ports ul {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.ports li {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--s-2);
		overflow-wrap: anywhere;
	}
	.kind {
		font-size: var(--t-sm);
		color: var(--tx2);
	}
	/* The lead card: tile, the state and its sentence, then two readouts at the right. */
	.lead {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: var(--s-4) var(--s-5);
	}
	.now {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-2);
		min-width: 0;
	}
	.sentence,
	.where,
	.purpose,
	.code,
	.impact,
	.buttons,
	.record {
		margin: 0;
	}
	.panel {
		margin: 0;
		padding: var(--s-3) var(--s-4);
	}
	.sentence {
		font-size: var(--t-md);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		max-width: 44ch;
	}
	.where {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.readouts {
		grid-column: 1 / -1;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-3);
		margin: 0;
	}
	.readouts > div {
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
		min-width: 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-md);
		background: var(--sf2);
	}
	dt {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	dd {
		display: flex;
		flex-direction: column;
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	dd.quiet {
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	dd .sub {
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
		color: var(--ink2);
	}
	@media (min-width: 720px) {
		.lead {
			grid-template-columns: auto minmax(0, 1fr) minmax(0, 22rem);
		}
		.readouts {
			grid-column: auto;
		}
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
		margin-top: var(--s-4);
		padding-top: var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	.impact {
		flex: 1 1 18rem;
		color: var(--ink2);
		max-width: 60ch;
	}
	/* Out of action: the card takes the lamp's ink outline (never red). */
	:global(.card.state.out) {
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--ink);
	}

	.purpose {
		font-size: var(--t-md);
		max-width: 60ch;
		overflow-wrap: anywhere;
	}
	.upkeep {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--t-sm);
	}
	.upkeep li {
		display: flex;
		align-items: flex-start;
		gap: var(--s-2);
		min-width: 0;
	}
	.upkeep :global(svg) {
		flex: none;
		margin-top: var(--s-h);
		color: var(--ink3);
	}
	.every {
		color: var(--ink2);
	}
	.code {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.code strong {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.wrap {
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
		padding: var(--s-3) var(--card-pad);
		overflow-wrap: anywhere;
	}
	.what {
		font-weight: var(--w-semi);
	}
	.when {
		font-size: var(--t-sm);
		color: var(--ink2);
	}

	/* Help, guides and manuals: only the groups the item has, side by side when there is room. */
	.groups {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
	}
	.groups section {
		min-width: 0;
		border-top: 1px solid var(--ln);
		margin-top: -1px;
	}
	.groups section + section {
		border-left: 1px solid var(--ln);
		margin-left: -1px;
	}
	h3 {
		margin: 0;
		padding: var(--s-3) var(--card-pad) var(--s-1);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.record {
		padding: var(--s-3) var(--card-pad);
		border-top: 1px solid var(--ln);
		font-size: var(--t-sm);
	}
</style>
