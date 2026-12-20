<script lang="ts">
	// The people or the times of a date, newest first, in the History panel beside the order's own
	// (docs/REFERENCE.md "Service page"). Read when it is opened; what a leader may not see is not
	// sent. A change made in "Change this service", a title, a clear and a delete can be undone here.
	import { onMount } from 'svelte';
	import { Button, EmptyState } from '#lib/components/ui/index.js';
	import { sentWords } from '#lib/order-send.js';
	import type { DayHistory, HistoryLine } from '#lib/service-make.js';
	import { toast } from '#lib/toast.svelte.js';
	import { postMake } from './make-post.js';

	let { date, what, canUndo }: { date: string; what: 'people' | 'times'; canUndo: boolean } =
		$props();

	let history = $state.raw<DayHistory | null>(null);
	let problem = $state(false);
	let busy = $state(0);
	const lines = $derived(history?.[what] ?? []);

	async function load() {
		problem = false;
		try {
			const res = await fetch(`/my/schedule/${date}/history`);
			if (!res.ok) throw new Error(String(res.status));
			history = (await res.json()) as DayHistory;
		} catch {
			problem = true;
		}
	}
	onMount(load);

	async function undo(l: HistoryLine) {
		busy = l.undo!;
		const r = await postMake(l.act ? 'undoAct' : 'undoChange', { id: String(l.undo) });
		busy = 0;
		toast.show({ message: r.message, tone: r.ok ? 'ok' : 'error' });
		if (r.ok) await load();
	}
</script>

{#if problem}
	<p role="alert">The history did not load.</p>
	<Button variant="secondary" onclick={load}>Try again</Button>
{:else if !history}
	<p class="quiet" role="status">Loading the history</p>
{:else if !lines.length}
	<EmptyState title="Nothing has been changed yet" icon="clock">
		{what === 'people'
			? 'Who is put on or comes off this day will be listed here.'
			: 'Changes to the times, places and numbers of this day will be listed here.'}
	</EmptyState>
{:else}
	<ol>
		{#each lines as l (l.id)}
			<li>
				<p>{l.words}</p>
				<p class="quiet">{l.by ? `${l.by}, ` : ''}{sentWords(l.at)}</p>
				{#if l.undo && canUndo}
					<Button
						variant="secondary"
						size="sm"
						busy={busy === l.undo}
						busyLabel="Undoing"
						disabled={busy > 0}
						onclick={() => undo(l)}
					>
						Undo this change
					</Button>
				{/if}
			</li>
		{/each}
	</ol>
{/if}

<style>
	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		justify-items: start;
		gap: var(--s-1);
		padding-block: var(--s-3);
		border-bottom: 1px solid var(--ln);
		overflow-wrap: anywhere;
	}
	li:last-child {
		border-bottom: 0;
	}
	p {
		margin: 0;
		line-height: var(--lh-snug);
	}
	.quiet {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
