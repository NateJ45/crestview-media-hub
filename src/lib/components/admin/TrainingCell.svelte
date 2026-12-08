<script lang="ts">
	// One Training cell at rest: a quiet chip (Trained, Learning, or a faint dash for "Not
	// trained", the words kept for screen readers) instead of a bordered select. Pressing it
	// opens the editor the page passes in (its EditCell: choose, then Save; Enter saves, Esc puts
	// it back), so every write still goes through `?/training` and the Sheet's `expected` check.
	// When the pick is saved or undone the cell folds back to its chip and focus returns to it.
	import type { Snippet } from 'svelte';
	import type { CellEdits } from '#lib/admin-cells.svelte.js';
	import { jobWordTeam } from '#lib/rota-teams.js';
	import Icon from '../Icon.svelte';
	import TrainingChip from '../ui/TrainingChip.svelte';

	let {
		edits,
		key,
		server,
		label,
		edit
	}: {
		edits: CellEdits;
		key: string;
		server: string;
		/** "Sound, Pat": the job and the person. */
		label: string;
		/** The editor shown while a level is being chosen. */
		edit: Snippet;
	} = $props();

	const value = $derived(edits.value(key, server));
	const level = $derived<'trained' | 'learning' | 'none'>(
		value === 'Trained' ? 'trained' : value === 'Training' ? 'learning' : 'none'
	);
	// Any pick, pending save or refusal keeps the editor open; otherwise the chip comes back.
	const busy = $derived(edits.editing(key) || !!edits.pending[key] || !!edits.problems[key]);
	let open = $state(false);
	let chip = $state<HTMLButtonElement>();
	let box = $state<HTMLElement>();

	function show() {
		edits.focus(key, server);
		open = true;
		queueMicrotask(() => {
			const sel = box?.querySelector('select');
			sel?.focus();
			try {
				sel?.showPicker?.();
			} catch {
				// Not allowed without a fresh press: the focused select still opens with a key.
			}
		});
	}

	$effect(() => {
		if (open && !busy) {
			open = false;
			queueMicrotask(() => chip?.focus());
		}
	});
</script>

{#if open}
	<div bind:this={box}>
		{@render edit()}
	</div>
{:else}
	<span class="rest">
		<button bind:this={chip} type="button" class="chipbtn" aria-haspopup="listbox" onclick={show}>
			<!-- Named by the chip's own word plus hidden words, so the word a voice user sees
			     ("Learning") is in the name (WCAG 2.5.3). -->
			<span class="visually-hidden">{label}: </span>
			{#if level === 'none'}
				<span class="visually-hidden">Not trained</span>
				<span aria-hidden="true"><TrainingChip {level} words="–" /></span>
			{:else}
				<TrainingChip {level} />
			{/if}
			<span class="visually-hidden">. Change</span>
			<span class="chev" aria-hidden="true"><Icon name="chevron" size={14} stroke={2.4} /></span>
		</button>
		{#if edits.saved[key]}<span class="adm-saved" role="status">
				{jobWordTeam(label.split(',')[0]) === 'creative' ? 'Saved' : 'Saved to the Sheet'}
			</span>{/if}
	</span>
{/if}

<style>
	.rest {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-1);
		min-width: 0;
	}
	.chipbtn {
		display: inline-flex;
		align-items: center;
		gap: var(--s-h);
		min-height: 40px;
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-pill);
		background: transparent;
		color: var(--ink);
		font: inherit;
		cursor: pointer;
		transition: background-color var(--dur-1) var(--press);
	}
	/* A level word never breaks inside itself: the column grows, or the table scrolls. */
	.chipbtn :global(.sc) {
		flex: none;
		max-width: none;
		white-space: nowrap;
	}
	.chipbtn :global(.sc .words),
	.chipbtn :global(.sc .w) {
		overflow-wrap: normal;
		white-space: nowrap;
	}
	.chipbtn {
		flex: none;
	}
	.chev {
		display: inline-flex;
		transform: rotate(90deg);
		color: var(--ink3);
		opacity: 0.6;
	}
	.chipbtn:hover,
	.chipbtn:focus-visible {
		background: var(--sf2);
	}
	.chipbtn:hover .chev,
	.chipbtn:focus-visible .chev {
		opacity: 1;
	}
	.chipbtn:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 1px;
	}
	@media (pointer: coarse) {
		.chipbtn {
			min-height: 44px;
		}
	}
</style>
