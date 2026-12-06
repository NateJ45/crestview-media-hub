<script lang="ts">
	// The "What did you change?" sheet: one tap answers plus a box in the person's own words.
	// It only collects the note (bindable `note`); the page's form submits it. Place it inside
	// the <form>, and give the Save button a label with `submitLabel`.
	//  - open (bindable): whether the sheet shows.
	//  - note (bindable): the text, from a quick answer or typed.
	//  - id: the box's id, so the page can focus it when the sheet opens.
	import { Button, Field, Sheet } from '#lib/components/ui/index.js';
	import { quickNotesFor } from './mode.js';
	import type { EditorKind } from './mode.js';

	let {
		open = $bindable(false),
		note = $bindable(''),
		submitting = false,
		error = null,
		id = 'save-note',
		title = 'What did you change?',
		intro = 'A few words for the history, so the team can see what is new.',
		submitLabel = 'Save',
		kind,
		quick
	}: {
		open?: boolean;
		note?: string;
		submitting?: boolean;
		error?: string | null;
		id?: string;
		title?: string;
		intro?: string;
		submitLabel?: string;
		/** What is being edited: picks the quick answers. An explicit `quick` wins. */
		kind?: EditorKind;
		quick?: readonly string[];
	} = $props();
	const list = $derived(quick ?? quickNotesFor(kind));
</script>

<div class="save-sheet">
	<Sheet bind:open {title}>
		<p class="sheet-p">{intro}</p>
		<div class="quick" role="group" aria-label="Quick answers">
			{#each list as q (q)}
				<button type="button" class="qn" class:on={note === q} onclick={() => (note = q)}>
					{q}
				</button>
			{/each}
		</div>
		<Field
			label="In your own words"
			{id}
			name="note"
			bind:value={note}
			{error}
			maxlength={200}
			autocomplete="off"
		/>
		{#if !note.trim()}
			<p class="sheet-p">Pick an answer or type a few words, then {submitLabel}.</p>
		{/if}
		{#snippet footer()}
			<Button type="submit" disabled={submitting || !note.trim()}>
				{submitting ? 'Saving' : submitLabel}
			</Button>
			<Button type="button" variant="secondary" onclick={() => (open = false)}>Keep writing</Button>
		{/snippet}
	</Sheet>
</div>

<style>
	.sheet-p {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.quick {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.qn {
		min-height: var(--tap);
		padding: 0 var(--s-4);
		border: 1px solid var(--ln2);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
		transition:
			transform var(--dur-1) var(--press),
			background var(--dur-1) var(--press);
	}
	.qn:active {
		transform: scale(0.97);
	}
	.qn.on {
		border-color: var(--acc);
		background: var(--accbg);
	}
	.qn:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
</style>
