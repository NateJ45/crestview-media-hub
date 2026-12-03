<script lang="ts">
	// One setting inside a `SettingsGroup` (DESIGN.md "Settings groups and rows"): the name and a
	// one-line hint on the left, the control on the right (a switch, a segmented control, a
	// button). Narrow, or with `stack`, the control drops under the words and takes the full
	// width (a table, a form, a list). Rows are divided by a hairline the group draws (`SettingsGroup`).
	import type { Snippet } from 'svelte';

	let {
		label,
		hint,
		id,
		stack = false,
		inline = false,
		children
	}: {
		label: string;
		/** One quiet line under the name: what it does or its state in words. */
		hint?: string;
		/** The control's id when the row labels a single field (`<label for>`); otherwise the
		 * row is plain text and the control names itself. */
		id?: string;
		/** Control under the words at every width. */
		stack?: boolean;
		/** Control beside the words at every width: only for a short control (a state chip, a
		 * one-word value), so a phone does not spend a line on it. */
		inline?: boolean;
		children: Snippet;
	} = $props();
</script>

<div class="row" class:stack class:inline>
	<div class="words">
		{#if id}<label class="name" for={id}>{label}</label>{:else}<p class="name">{label}</p>{/if}
		{#if hint}<p class="hint">{hint}</p>{/if}
	</div>
	<div class="control">{@render children()}</div>
</div>

<style>
	.row {
		display: grid;
		gap: var(--s-3);
		align-items: center;
		padding: var(--s-4) var(--card-pad);
		min-width: 0;
	}
	.words {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.name {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		color: var(--ink);
	}
	.hint {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
		line-height: var(--lh-body);
		color: var(--ink3);
		max-width: 56ch;
	}
	.control {
		min-width: 0;
	}
	/* A short control stays beside the words even on a phone. */
	.row.inline {
		grid-template-columns: minmax(0, 1fr) auto;
	}
	.row.inline .control {
		justify-self: end;
	}
	/* Words left, control right once the group has room. The group is the container. */
	@container sgroup (min-width: 30rem) {
		.row:not(.stack) {
			grid-template-columns: minmax(0, 1fr) auto;
			gap: var(--s-6);
		}
		.row:not(.stack) .control {
			justify-self: end;
		}
	}
</style>
