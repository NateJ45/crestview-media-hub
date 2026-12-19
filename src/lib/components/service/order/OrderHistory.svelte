<script lang="ts">
	// "History" of one order, in the page's side panel, for the leaders who plan it (FEATURE-RULES.md
	// "Order history"): who changed what and when, newest first, read when it is opened. "Put this
	// version back" makes that list the working copy, and is itself the next line here. What the team
	// sees stays until a leader shows the order again.
	import { Button, EmptyState } from '#lib/components/ui/index.js';
	import { historyTitle, type OrderHistory } from '#lib/order-history.js';
	import { sentWords } from '#lib/order-send.js';
	import { toast } from '#lib/toast.svelte.js';
	import { postOrder } from './order-post.js';
	import { postLead } from '../lead-post.js';

	let {
		date,
		serviceId,
		service,
		canRestore,
		settle
	}: {
		date: string;
		serviceId: string;
		service: string;
		/** Never on a day that has passed. */
		canRestore: boolean;
		/** Saves what is waiting in the list first; its version then, or null when it could not save. */
		settle: () => Promise<number | null>;
	} = $props();

	let history = $state.raw<OrderHistory | null>(null);
	let problem = $state('');
	let busy = $state(0);
	const ids = $derived({ date, serviceId, service });

	async function load() {
		problem = '';
		const r = await postOrder('orderHistory', ids);
		if (r.type === 'success' && r.data?.history) history = r.data.history as OrderHistory;
		else problem = 'The history did not load.';
	}
	$effect(() => {
		void ids;
		load();
	});

	async function putBack(id: number) {
		busy = id;
		const at = await settle();
		if (at === null) {
			busy = 0;
			toast.show({
				message: 'Your last change has not saved. Sort that out first.',
				tone: 'error'
			});
			return;
		}
		const r = await postLead(
			'orderRestore',
			{ ...ids, historyId: String(id), version: String(Math.max(at, history?.version ?? 0)) },
			`/my/schedule/${date}`
		);
		busy = 0;
		toast.show({ message: r.message, tone: r.ok ? 'ok' : 'error' });
		await load();
	}
</script>

{#if problem}
	<p role="alert">{problem}</p>
	<Button variant="secondary" onclick={load}>Try again</Button>
{:else if !history}
	<p class="quiet" role="status">Loading the history</p>
{:else if !history.entries.length}
	<EmptyState title="Nothing has been changed yet" icon="clock">
		This service shows its order as it came. Every change a leader makes will be listed here.
	</EmptyState>
{:else}
	<ol>
		{#each history.entries as e (e.id)}
			<li>
				<h3>{historyTitle(e)}</h3>
				<p class="quiet">{e.by || 'A leader'}, {sentWords(e.at)}</p>
				{#if e.changes.length > 1}
					<ul>
						{#each e.changes as c, i (i)}<li>{c}</li>{/each}
					</ul>
				{/if}
				<details>
					<summary>The order then</summary>
					<ol class="then">
						{#each e.lines as l, i (i)}
							<li>
								<span>{l.title}{l.key ? ` (${l.key})` : ''}</span>
								<span class="quiet">{l.length}</span>
							</li>
						{:else}
							<li class="quiet">It was empty.</li>
						{/each}
					</ol>
				</details>
				{#if e.current}
					<p class="quiet">This is the order now.</p>
				{:else if canRestore}
					<Button
						variant="secondary"
						size="sm"
						busy={busy === e.id}
						busyLabel="Putting back"
						disabled={busy > 0}
						onclick={() => putBack(e.id)}
					>
						Put this version back
					</Button>
				{/if}
			</li>
		{/each}
	</ol>
{/if}

<style>
	ol,
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	ol > li {
		display: grid;
		justify-items: start;
		gap: var(--s-1);
		min-width: 0;
		padding-block: var(--s-3);
		border-bottom: 1px solid var(--ln);
		overflow-wrap: anywhere;
	}
	ol > li:last-child {
		border-bottom: 0;
	}
	h3,
	p {
		margin: 0;
	}
	h3 {
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
	}
	ul {
		display: grid;
		gap: var(--s-1);
		padding-inline-start: var(--s-4);
		list-style: disc;
	}
	.quiet {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	details {
		width: 100%;
	}
	summary {
		display: flex;
		align-items: center;
		min-height: var(--tap);
		color: var(--acc);
		font-size: var(--t-sm);
		cursor: pointer;
	}
	.then > li {
		display: flex;
		justify-content: space-between;
		gap: var(--s-3);
		width: 100%;
		padding-block: var(--s-1);
	}
</style>
