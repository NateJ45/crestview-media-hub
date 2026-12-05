<script lang="ts">
	// One item's page body: what it is for, its guides, its open faults and the help cards
	// that mention it. Two columns from 900px so little scrolling is needed. On a phone the order
	// is what someone in a hurry wants: what it is, its manual, the help card, the guides, and
	// the faults last (unless there are some open). With no card or guide linked to the item, the
	// ones for its job or room stand in, and say so.
	import { slide } from 'svelte/transition';
	import { Card, EmptyState, ListRow } from '#lib/components/ui/index.js';
	import { faultWhen, FAULT_STATE_WORDS, type FaultState } from '#lib/faults.js';
	import { GEAR_KIND_WORDS, gearPath, jobWords, type GearItem } from '#lib/gear.js';
	import { prefersReducedMotion } from '#lib/motion.js';
	import Icon from '../Icon.svelte';
	import GearTile from './GearTile.svelte';
	import type { GearPhoto } from '#lib/server/gear.js';
	import DocRows from '../library/DocRows.svelte';
	import type { LibraryCard } from '#lib/library.js';

	let {
		item,
		guides,
		faults,
		cards,
		documents = [],
		photo = null,
		nearby = { cards: false, guides: false }
	}: {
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
	} = $props();
</script>

<div class="dash" class:quiet={faults.length === 0}>
	<Card class="s-7 m-12" title="What it is for">
		<div class="top">
			<GearTile kind={item.kind} job={item.job} size={photo ? 120 : 72} {photo} />
			<div class="facts">
				<p>{GEAR_KIND_WORDS[item.kind]} · {jobWords(item.job)} · {item.room || 'No room set'}</p>
			</div>
		</div>
		<p class="purpose">{item.purpose || 'A leader has not written this yet.'}</p>
		{#if item.state !== 'working'}
			<p class="warn">
				<Icon name="alert" size={20} />
				{item.state === 'out'
					? 'Do not rely on this today. Ask a leader what to use instead.'
					: 'Check this one carefully before the service.'}
			</p>
		{/if}
		<!-- The printed code beside the scannable one: typed when a scan fails. -->
		<p class="code">Sticker code: <strong>{gearPath(item.id).slice(1)}</strong></p>
	</Card>

	<Card
		class="s-5 m-12 faults"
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

	<Card class="s-12" title="Manual and documents" pad={documents.length ? 'flush' : 'line'}>
		{#if documents.length}
			<DocRows docs={documents} />
			<p class="record">
				<a href="/wiki/library/record?gear={item.id}">Record of changes</a>
			</p>
		{:else}
			Nothing in the library names this item yet.
		{/if}
	</Card>

	<Card
		class="s-7 m-12"
		title={nearby.guides ? `${jobWords(item.job)} guides` : 'Guides'}
		pad={guides.length ? 'flush' : 'line'}
	>
		{#if guides.length}
			<ul class="ui-list">
				{#each guides as g (g.slug)}
					<ListRow title={g.title} href="/wiki/{g.slug}">
						{#snippet leading()}<Icon name="book" size={20} />{/snippet}
					</ListRow>
				{/each}
			</ul>
		{:else}
			<EmptyState variant="line" title="No guide linked yet." />
		{/if}
	</Card>

	<Card
		class="s-5 m-12"
		title={nearby.cards ? `${jobWords(item.job)} help cards` : 'If something is wrong'}
		pad={cards.length ? 'flush' : 'line'}
	>
		{#if cards.length}
			<ul class="ui-list">
				{#each cards as c (c.slug)}
					<ListRow title={c.title} href="/my/help?card={c.slug}">
						{#snippet leading()}<Icon name="bulb" size={20} />{/snippet}
					</ListRow>
				{/each}
			</ul>
		{:else}
			No help card mentions this item.
		{/if}
	</Card>
</div>

<style>
	/* Phones: the fault list waits at the foot while nothing is open. */
	@media (max-width: 1023.98px) {
		.quiet :global(.faults) {
			order: 10;
		}
	}
	.record {
		margin: 0;
		padding: var(--s-3) var(--card-pad);
		border-top: 1px solid var(--ln);
		font-size: var(--t-sm);
	}
	.top {
		display: flex;
		align-items: center;
		gap: var(--s-4);
		min-width: 0;
	}
	.facts {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-2);
		min-width: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.facts p,
	.purpose,
	.warn,
	.code {
		margin: 0;
	}
	.code {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.code strong {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.purpose {
		font-size: var(--t-md);
		max-width: 60ch;
		overflow-wrap: anywhere;
	}
	.warn {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--warnbg);
		font-weight: var(--w-semi);
	}
	.warn :global(svg) {
		flex: none;
		color: var(--warn);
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
</style>
