<script lang="ts">
	// A document that came in after this order was started (DESIGN.md "The order list"): what it says
	// differently, each with "Use this" and "Keep ours", and one button for all of them. Nothing on
	// the order changes until a leader presses.
	import { Button } from '#lib/components/ui/index.js';
	import { listFlip, rise } from '#lib/motion.js';
	import type { EditorFile } from '#lib/service-order-edit.js';
	import { receivedLabel } from '#lib/worship.js';

	let {
		file,
		busy = '',
		onuse,
		onkeep
	}: {
		file: EditorFile;
		/** The key being sent, or 'all'. */
		busy?: string;
		onuse: (keys: string[]) => void;
		onkeep: (keys: string[]) => void;
	} = $props();
	const all = $derived(file.changes.map((c) => c.key));
</script>

<section class="newer" aria-labelledby="newer-h" transition:rise>
	<div class="head">
		<div>
			<h2 id="newer-h">A newer document came in</h2>
			<p>
				{receivedLabel(file.receivedAt)}. This is what it says differently. Your order has not been
				changed.{#if file.byAi}
					A computer picked the items out of it, so check them.{/if}
			</p>
		</div>
		<div class="acts">
			<Button
				variant="secondary"
				busy={busy === 'all'}
				busyLabel="Using"
				disabled={!!busy}
				onclick={() => onuse(all)}
			>
				Use all
			</Button>
			<Button variant="quiet" disabled={!!busy} onclick={() => onkeep(all)}>Keep ours</Button>
		</div>
	</div>
	<ul>
		{#each file.changes as c (c.key)}
			<li animate:listFlip>
				<div class="words">
					{#each c.words as w, i (i)}<span>{w}</span>{/each}
				</div>
				<div class="acts">
					<Button
						size="sm"
						variant="secondary"
						busy={busy === c.key}
						busyLabel="Using"
						disabled={!!busy}
						aria-label="Use this: {c.words.join('. ')}"
						onclick={() => onuse([c.key])}
					>
						Use this
					</Button>
					<Button
						size="sm"
						variant="quiet"
						disabled={!!busy}
						aria-label="Keep ours, not: {c.words.join('. ')}"
						onclick={() => onkeep([c.key])}
					>
						Keep ours
					</Button>
				</div>
			</li>
		{/each}
	</ul>
</section>

<style>
	.newer {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		box-shadow: var(--ring);
	}
	.head,
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-4);
	}
	.head > div:first-child,
	.words {
		flex: 1 1 14rem;
		min-width: 0;
	}
	h2 {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-bold);
	}
	p {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		min-height: var(--row-list);
		padding-block: var(--s-2);
		border-top: 1px solid var(--ln);
	}
	.words {
		display: grid;
		overflow-wrap: anywhere;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
</style>
