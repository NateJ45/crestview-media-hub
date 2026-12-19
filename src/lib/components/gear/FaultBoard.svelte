<script lang="ts">
	// The leaders' fault list: Open, Fixed or Archived chips with counts, the state of each fault
	// as one three-way control (FaultState, with an Undo toast), the other actions behind one
	// More menu, and a count per item so repeat offenders stand out. On a phone the By item
	// card is a fold under the list (Fold shows it whole from 1024px). Archive, never delete.
	import { serviceName } from '#lib/catalog.js';
	import { slide } from 'svelte/transition';
	import { enhance } from '$app/forms';
	import Notice from '#lib/components/content/Notice.svelte';
	import Fold from '#lib/components/admin/Fold.svelte';
	import {
		Badge,
		Button,
		Card,
		Chip,
		ChipRow,
		EmptyState,
		Menu,
		PageHeader
	} from '#lib/components/ui/index.js';
	import { busyEnhance, postAction } from '#lib/forms/enhance.js';
	import { faultCounts, faultWhen, REPEAT_AT, type Fault } from '#lib/faults.js';
	import { gearHref } from '#lib/gear.js';
	import { listFlip, prefersReducedMotion } from '#lib/motion.js';
	import { toast } from '#lib/toast.svelte.js';
	import GearTabs from './GearTabs.svelte';
	import FaultState from './FaultState.svelte';
	import { contextMenu } from '../ui/context-menu.svelte.js';

	let {
		faults,
		archived,
		gearStates,
		impact = {},
		item = null,
		message = null
	}: {
		/** "If this is out" per item id, for items on a booth map. */
		impact?: Record<string, string>;
		faults: Fault[];
		archived: Fault[];
		/** Live items' states, to offer "Mark it Watch it" only where it changes something. */
		gearStates: Record<string, string>;
		/** Show one item's faults only. */
		item?: string | null;
		message?: string | null;
	} = $props();

	let view = $state('open');

	const only = (list: Fault[]) => (item ? list.filter((f) => f.gearId === item) : list);
	const openList = $derived(only(faults.filter((f) => f.state !== 'fixed')));
	const fixedList = $derived(only(faults.filter((f) => f.state === 'fixed')));
	const archivedList = $derived(only(archived));
	const shown = $derived(
		view === 'archived' ? archivedList : view === 'fixed' ? fixedList : openList
	);
	const openCount = $derived(faults.filter((f) => f.state !== 'fixed').length);
	const stopping = $derived(faults.filter((f) => f.state === 'new' && f.stopping).length);
	const counts = $derived(faultCounts(faults));
	// One true sentence: what is open, and only then whether any of it is stopping someone.
	const status = $derived(
		openCount === 0
			? 'Nothing open.'
			: stopping
				? `${openCount} open, ${stopping} stopping someone.`
				: `${openCount} open, none stopping anyone.`
	);
	const EMPTY: Record<string, { title: string; words: string }> = {
		open: {
			title: 'Nothing open',
			words:
				'Everything reported is fixed or put away. New reports from gear pages and help cards show up here.'
		},
		fixed: {
			title: 'Nothing marked fixed',
			words: 'A fault moves here when its state is set to Fixed.'
		},
		archived: {
			title: 'Nothing is archived',
			words: 'Archive puts a fault away without deleting it.'
		}
	};
	const quick = () => (prefersReducedMotion() ? 0 : 200);

	/** Submit one of a row's hidden forms from its More menu. */
	const send = (formId: string) => () =>
		(document.getElementById(formId) as HTMLFormElement | null)?.requestSubmit();
	const menuFor = (f: Fault) => [
		...(f.gearId && gearStates[f.gearId] === 'working' && f.state !== 'fixed'
			? [{ label: 'Mark item "Watch it"', onselect: send(`watch-${f.id}`) }]
			: []),
		{ label: 'Archive', onselect: send(`archive-${f.id}`) }
	];
	/** The row's context menu is its "More" list, and only when that list has a choice in it. */
	const faultMenu = (f: Fault) => {
		const items = view === 'archived' ? [] : menuFor(f);
		return items.length > 1 ? { label: f.what, groups: [items] } : null;
	};
	const archivedToast = (id: string) =>
		toast.show({
			message: 'Archived.',
			tone: 'ok',
			undo: () => postAction('/my/gear/faults?/unarchive', { id })
		});
</script>

<PageHeader title="Gear" {status} />
<GearTabs current="/my/gear/faults" />
{#if message}<Notice>{message}</Notice>{/if}

<div class="bar" data-tour="fault-views">
	<ChipRow label="Which faults" wrap>
		<Chip
			label="Open"
			count={openList.length}
			selected={view === 'open'}
			onclick={() => (view = 'open')}
		/>
		<Chip
			label="Fixed"
			count={fixedList.length}
			selected={view === 'fixed'}
			onclick={() => (view = 'fixed')}
		/>
		<Chip
			label="Archived"
			count={archivedList.length}
			selected={view === 'archived'}
			onclick={() => (view = 'archived')}
		/>
	</ChipRow>
	{#if item}<Button href="/my/gear/faults" variant="quiet">Show every item</Button>{/if}
</div>

<div class="dash">
	<div class="s-8 m-12 col">
		{#if shown.length === 0}
			<Card>
				<EmptyState
					icon="check"
					kind={view === 'open' ? 'done' : 'first'}
					title={item ? 'Nothing here for this item' : EMPTY[view].title}
				>
					{EMPTY[view].words}
				</EmptyState>
			</Card>
		{:else}
			<ul>
				{#each shown as f (f.id)}
					<li
						class="fault {f.state}"
						class:stop={f.stopping && f.state !== 'fixed'}
						animate:listFlip
						transition:slide={{ duration: quick() }}
						use:contextMenu={() => faultMenu(f)}
					>
						<p class="what">{f.what}</p>
						<p class="meta">
							{#if f.gearId && gearStates[f.gearId]}
								<a href={gearHref(f.gearId)}>{f.gearName}</a>
							{:else}
								<span>{f.gearName ?? 'No item named'}</span>
							{/if}
							<span>{faultWhen(f.happenedAt)}</span>
							{#if f.special || f.service}<span>
									{f.special || serviceName(f.service ?? '')}
								</span>{/if}
							<span>From {f.person}</span>
							{#if f.card}<a href="/admin/panic/{f.card}">
									Help card{f.step ? `, step ${f.step}` : ''}
								</a>{/if}
						</p>
						{#if f.gearId && f.state !== 'fixed' && impact[f.gearId]}
							<p class="impact">{impact[f.gearId]}</p>
						{/if}
						{#if f.stopping && f.state !== 'fixed'}
							<p class="tags"><Badge tone="warn" dot>Stopping someone</Badge></p>
						{/if}
						<div class="acts">
							{#if view === 'archived'}
								<form method="post" action="?/unarchive" use:enhance>
									<input type="hidden" name="id" value={f.id} />
									<Button type="submit" size="sm" variant="secondary">Bring back</Button>
								</form>
							{:else}
								<FaultState id={f.id} state={f.state} />
								<Menu label="More" items={menuFor(f)} />
								<form
									id="watch-{f.id}"
									method="post"
									action="?/watch"
									class="hid"
									use:busyEnhance={{ toast: true }}
								>
									<input type="hidden" name="gear" value={f.gearId ?? ''} />
								</form>
								<form
									id="archive-{f.id}"
									method="post"
									action="?/archive"
									class="hid"
									use:busyEnhance={{ after: (r) => r.type === 'success' && archivedToast(f.id) }}
								>
									<input type="hidden" name="id" value={f.id} />
								</form>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</div>

	<div class="s-4 m-12 byitem">
		<Fold title="By item" figure={counts.length ? String(counts.length) : ''}>
			<Card tour="fault-by-item" title="By item" pad={counts.length ? 'flush' : 'line'}>
				{#if counts.length}
					<ul class="ui-list">
						{#each counts as c (c.id)}
							<li>
								<a class="count" href="/my/gear/faults?item={c.id}" aria-current={item === c.id}>
									<span class="cname">
										{c.name}
										{#if c.total >= REPEAT_AT}<Badge tone="warn">Keeps happening</Badge>{/if}
									</span>
									<span class="o">
										{c.open ? `${c.open} open of ${c.total}` : `${c.total} fixed`}
									</span>
								</a>
							</li>
						{/each}
					</ul>
				{:else}
					<EmptyState variant="line" title="No faults on any item yet." />
				{/if}
			</Card>
		</Fold>
	</div>
</div>

<style>
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.col {
		min-width: 0;
	}
	.dash {
		align-items: start;
	}
	.col ul {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.fault {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
		padding: var(--s-4) var(--card-pad);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
		overflow-wrap: anywhere;
		transition: box-shadow var(--dur-2) var(--ease-out);
	}
	.fault.stop {
		box-shadow:
			inset 4px 0 0 var(--warn),
			var(--e-1);
	}
	.what,
	.meta,
	.impact,
	.tags {
		margin: 0;
	}
	.impact {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.what {
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	/* The state control fills the row on a phone; More sits beside or under it. */
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
	}
	.acts > :global(form:first-child) {
		flex: 1 1 18rem;
	}
	.hid {
		display: none;
	}
	/* The fold's bar names the card on a phone, so the card's own header would say it twice. */
	@media (max-width: 1023.98px) {
		.byitem :global(.ch) {
			display: none;
		}
	}
	.count {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding: var(--s-2) var(--card-pad);
		color: var(--ink);
		text-decoration: none;
	}
	.count:hover {
		background: var(--sf2);
	}
	.count[aria-current='true'] {
		background: var(--accbg);
	}
	.cname {
		display: flex;
		flex: 1;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		min-width: 0;
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.o {
		white-space: nowrap;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
