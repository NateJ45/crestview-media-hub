<script lang="ts">
	// Lines of the document that could not be placed, beside the order (DESIGN.md "The order list").
	// Each is dragged in by its grip or added with its button (WCAG 2.5.7), or left out, which can be
	// undone under the order. Never dropped without being shown, and nothing is made up for them.
	import { Button } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import { listFlip, rise } from '#lib/motion.js';
	import type { LeftLine } from '#lib/order-from-doc.js';

	let {
		lines,
		uncounted = 0,
		dragging = null,
		onadd,
		onout,
		ongrip,
		ongripmove,
		ongripend
	}: {
		lines: LeftLine[];
		/** Read before lines were kept in words: only how many. */
		uncounted?: number;
		dragging?: string | null;
		onadd: (line: LeftLine) => void;
		onout: (line: LeftLine) => void;
		ongrip: (e: PointerEvent, id: string) => void;
		ongripmove: (e: PointerEvent) => void;
		ongripend: (e: PointerEvent, commit: boolean) => void;
	} = $props();
</script>

<section class="waiting" aria-labelledby="waiting-h" transition:rise>
	<h2 id="waiting-h">Could not be placed{lines.length ? ` (${lines.length})` : ''}</h2>
	{#if lines.length}
		<p>From the document. Drag a line to where it belongs, or add it and move it.</p>
		<ul>
			{#each lines as line (line.id)}
				<li animate:listFlip class:dragging={dragging === line.id}>
					<span
						class="grip"
						aria-hidden="true"
						role="presentation"
						onpointerdown={(e) => ongrip(e, line.id)}
						onpointermove={ongripmove}
						onpointerup={(e) => ongripend(e, true)}
						onpointercancel={(e) => ongripend(e, false)}
					>
						<Icon name="grip" size={18} stroke={2.2} />
					</span>
					<div class="in">
						<span>{line.text}</span>
						<div class="acts">
							<Button
								size="sm"
								variant="secondary"
								aria-label="Add to the order: {line.text}"
								onclick={() => onadd(line)}
							>
								Add
							</Button>
							<Button
								size="sm"
								variant="quiet"
								aria-label="Leave out: {line.text}"
								onclick={() => onout(line)}
							>
								Leave out
							</Button>
						</div>
					</div>
				</li>
			{/each}
		</ul>
	{/if}
	{#if uncounted}
		<p>
			{uncounted === 1 ? 'One line' : `${uncounted} lines`} of the document could not be read into words
			here. Check the document itself.
		</p>
	{/if}
</section>

<style>
	.waiting {
		display: grid;
		align-content: start;
		gap: var(--s-2);
		min-width: 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		box-shadow: var(--ring);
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
		display: flex;
		align-items: stretch;
		min-width: 0;
		border-top: 1px solid var(--ln);
	}
	li.dragging {
		opacity: 0.55;
		background: var(--sf2);
	}
	.grip {
		flex: none;
		display: grid;
		place-items: center;
		width: var(--s-8);
		color: var(--ink2);
		cursor: grab;
		touch-action: none;
		user-select: none;
	}
	.grip:active {
		cursor: grabbing;
	}
	.in {
		flex: 1;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-1) var(--s-3);
		min-height: var(--row-list);
		min-width: 0;
		padding-block: var(--s-2);
	}
	.in > span {
		flex: 1 1 10rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.acts {
		display: flex;
		gap: var(--s-2);
	}
</style>
