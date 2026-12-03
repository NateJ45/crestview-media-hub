<script lang="ts">
	// The coordinators' fault list: open, fixed or archived reports, the state of each as
	// three buttons, and a count per item so repeat offenders stand out. Archive, never delete.
	import { slide } from 'svelte/transition';
	import { enhance } from '$app/forms';
	import ContentHeader from '#lib/components/content/ContentHeader.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import { Badge, Button, Card, EmptyState, Segmented } from '#lib/components/ui/index.js';
	import {
		faultCounts,
		faultWhen,
		FAULT_STATE_WORDS,
		FAULT_STATES,
		REPEAT_AT,
		type Fault
	} from '#lib/faults.js';
	import { gearHref } from '#lib/gear.js';
	import { listFlip, prefersReducedMotion } from '#lib/motion.js';
	import Icon from '../Icon.svelte';

	let {
		faults,
		archived,
		gearStates,
		item = null,
		message = null
	}: {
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
	const shown = $derived(
		only(
			view === 'archived'
				? archived
				: faults.filter((f) => (view === 'fixed' ? f.state === 'fixed' : f.state !== 'fixed'))
		)
	);
	const openCount = $derived(faults.filter((f) => f.state !== 'fixed').length);
	const stopping = $derived(faults.filter((f) => f.state === 'new' && f.stopping).length);
	const counts = $derived(faultCounts(faults));
	const status = $derived(`${openCount} open, ${stopping} new and stopping someone.`);
	const quick = () => (prefersReducedMotion() ? 0 : 200);
	const icons = { new: 'alert', looking: 'search', fixed: 'check' } as const;
</script>

<ContentHeader {status} />
{#if message}<Notice>{message}</Notice>{/if}

<div class="bar" data-tour="fault-views">
	<Segmented
		options={[
			{ value: 'open', label: 'Open' },
			{ value: 'fixed', label: 'Fixed' },
			{ value: 'archived', label: 'Archived' }
		]}
		bind:value={view}
		name="fault-view"
		legend="Which faults"
	/>
	{#if item}<Button href="/admin/faults" variant="quiet">Show every item</Button>{/if}
</div>

<div class="dash">
	<div class="s-8 m-12 col">
		{#if shown.length === 0}
			<Card>
				<EmptyState icon="check" title={view === 'open' ? 'Nothing open' : 'Nothing here'}>
					Reports from gear pages and help cards show up here.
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
					>
						<div class="top">
							<p class="what">{f.what}</p>
							<span class="tags">
								{#if f.stopping && f.state !== 'fixed'}
									<Badge tone="warn" dot>Stopping someone</Badge>
								{/if}
								<span class="state s-{f.state}">
									<Icon name={icons[f.state]} size={16} stroke={2.4} />
									{FAULT_STATE_WORDS[f.state]}
								</span>
							</span>
						</div>
						<p class="meta">
							{#if f.gearId && gearStates[f.gearId]}
								<a href={gearHref(f.gearId)}>{f.gearName}</a>
							{:else}
								<span>{f.gearName ?? 'No item named'}</span>
							{/if}
							<span>{faultWhen(f.happenedAt)}</span>
							{#if f.service}<span>{f.service}</span>{/if}
							<span>From {f.person}</span>
							{#if f.card}<a href="/admin/panic/{f.card}">
									Help card{f.step ? `, step ${f.step}` : ''}
								</a>{/if}
						</p>
						<div class="acts">
							{#if view === 'archived'}
								<form method="post" action="?/unarchive" use:enhance>
									<input type="hidden" name="id" value={f.id} />
									<Button type="submit" size="sm" variant="secondary">Bring back</Button>
								</form>
							{:else}
								<form
									method="post"
									action="?/state"
									class="states"
									aria-label="State of: {f.what}"
									use:enhance
								>
									<input type="hidden" name="id" value={f.id} />
									{#each FAULT_STATES as s (s)}
										<button
											type="submit"
											name="state"
											value={s}
											class="seg-btn"
											aria-pressed={f.state === s}
										>
											{FAULT_STATE_WORDS[s]}
										</button>
									{/each}
								</form>
								{#if f.gearId && gearStates[f.gearId] === 'working' && f.state !== 'fixed'}
									<form method="post" action="?/watch" use:enhance>
										<input type="hidden" name="gear" value={f.gearId} />
										<Button type="submit" size="sm" variant="secondary" icon="alert">
											Mark item "Watch it"
										</Button>
									</form>
								{/if}
								<form method="post" action="?/archive" use:enhance>
									<input type="hidden" name="id" value={f.id} />
									<Button type="submit" size="sm" variant="quiet">Archive</Button>
								</form>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</div>

	<Card
		tour="fault-by-item"
		class="s-4 m-12"
		title="By item"
		pad={counts.length ? 'flush' : 'line'}
	>
		{#if counts.length}
			<ul class="ui-list">
				{#each counts as c (c.id)}
					<li>
						<a class="count" href="/admin/faults?item={c.id}" aria-current={item === c.id}>
							<span class="cname">
								{c.name}
								{#if c.total >= REPEAT_AT}<Badge tone="warn">Keeps happening</Badge>{/if}
							</span>
							<span class="n readout">
								{c.total}<span class="visually-hidden"> faults,</span>
							</span>
							<span class="o">{c.open} open</span>
						</a>
					</li>
				{/each}
			</ul>
		{:else}
			No faults on any item yet.
		{/if}
	</Card>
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
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--s-2) var(--s-4);
	}
	.what,
	.meta {
		margin: 0;
	}
	.what {
		flex: 1 1 16rem;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	.tags,
	.acts,
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
	}
	.meta {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.state {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.s-new {
		color: var(--warn);
	}
	.s-looking {
		color: var(--acc);
	}
	.s-fixed {
		color: var(--ink2);
	}
	.states {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-h);
		padding: var(--s-h);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.seg-btn {
		min-height: var(--btn-h-sm);
		padding: var(--s-h) var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
		transition:
			background-color var(--dur-2) var(--ease-out),
			color var(--dur-2) var(--ease-out);
	}
	.seg-btn[aria-pressed='true'] {
		background: var(--sf);
		color: var(--acc);
		box-shadow: var(--e-1);
		font-weight: var(--w-bold);
	}
	.seg-btn:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 1px;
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
	.n {
		font-size: var(--t-lg);
	}
	.o {
		white-space: nowrap;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
