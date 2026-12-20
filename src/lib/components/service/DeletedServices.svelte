<script lang="ts">
	// Services deleted from days to come, each with "Bring it back" (docs/REFERENCE.md "Title, clear
	// and delete"): at the end of "Add a service", and on a date whose last service was deleted.
	// Nothing is drawn while there are none.
	import { onMount } from 'svelte';
	import { Button } from '#lib/components/ui/index.js';
	import type { DeletedService } from '#lib/service-acts.js';
	import { dayDate } from '#lib/team.js';
	import { toast } from '#lib/toast.svelte.js';
	import { postMake, readActs } from './make-post.js';

	let { date = '', ondone }: { date?: string; ondone?: () => void } = $props();

	let list = $state.raw<DeletedService[]>([]);
	let busy = $state(0);
	const shown = $derived(date ? list.filter((d) => d.date === date) : list);

	const load = async () => void (list = (await readActs())?.deleted ?? []);
	onMount(load);

	async function back(id: number) {
		busy = id;
		const r = await postMake('undoAct', { id: String(id) });
		busy = 0;
		toast.show({ message: r.message, tone: r.ok ? 'ok' : 'error' });
		if (!r.ok) return;
		await load();
		ondone?.();
	}
</script>

{#if shown.length}
	<section>
		<h3>Deleted services</h3>
		<ul>
			{#each shown as d (d.id)}
				<li>
					<span class="words">
						<b>{d.name}</b>
						<span>{dayDate(d.date)}{d.by ? `, deleted by ${d.by}` : ''}</span>
					</span>
					<Button
						variant="secondary"
						size="sm"
						busy={busy === d.id}
						busyLabel="Saving"
						disabled={busy > 0}
						aria-label="Bring back {d.name} on {dayDate(d.date)}"
						onclick={() => back(d.id)}
					>
						Bring it back
					</Button>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	section {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
		text-align: start;
	}
	h3 {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		padding-block: var(--s-2);
		border-bottom: 1px solid var(--ln);
	}
	.words {
		display: grid;
		flex: 1 1 0;
		min-width: 0;
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	b {
		font-weight: var(--w-semi);
	}
	.words span {
		color: var(--ink2);
	}
</style>
