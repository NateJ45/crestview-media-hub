<script lang="ts">
	// One editable cell: a dropdown (or a text box), saved with a button so moving through
	// the list with the keyboard never writes to the Sheet by accident.
	import { enhance } from '$app/forms';
	import type { CellEdits } from '#lib/admin-cells.svelte.js';

	let {
		edits,
		key,
		server,
		action,
		label,
		fields,
		options = null,
		needed = false,
		shownValue = (v: string) => v
	}: {
		edits: CellEdits;
		key: string;
		/** The live value from the rota copy. */
		server: string;
		/** Form action, e.g. "?/slot". */
		action: string;
		/** Accessible name, e.g. "Traditional Sound, Sun, Nov 29". */
		label: string;
		/** Hidden fields identifying the cell (id, slot...). */
		fields: Record<string, string>;
		/** Dropdown choices; null means a text box. */
		options?: { value: string; label: string }[] | null;
		/** Mark the cell as still needed. */
		needed?: boolean;
		shownValue?: (v: string) => string;
	} = $props();

	const value = $derived(edits.value(key, server));
	const changed = $derived(
		key in edits.drafts && edits.drafts[key] !== edits.expected(key, server)
	);
	const problem = $derived(edits.problems[key]);
	const pending = $derived(!!edits.pending[key]);
	// Keep the current value choosable even if the Sheet's list no longer has it.
	const opts = $derived(
		options && !options.some((o) => o.value === value)
			? [...options, { value, label: shownValue(value) }]
			: options
	);
</script>

<form method="POST" {action} use:enhance={edits.enhancer(key)} class="cell">
	{#each Object.entries(fields) as [name, v] (name)}
		<input type="hidden" {name} value={v} />
	{/each}
	<input type="hidden" name="expected" value={edits.expected(key, server)} />
	{#if opts}
		<select
			name="value"
			class="adm-select"
			class:needed={needed && value === ''}
			class:changed
			aria-label={label}
			{value}
			onfocus={() => edits.focus(key, server)}
			onblur={() => edits.blur(key)}
			onchange={(e) => edits.choose(key, e.currentTarget.value)}
		>
			{#each opts as o (o.value)}
				<option value={o.value}>{o.label}</option>
			{/each}
		</select>
	{:else}
		<input
			name="value"
			class="adm-select"
			class:changed
			aria-label={label}
			maxlength="500"
			{value}
			onfocus={() => edits.focus(key, server)}
			onblur={() => edits.blur(key)}
			oninput={(e) => edits.choose(key, e.currentTarget.value)}
		/>
	{/if}
	{#if changed || problem}
		<span class="acts">
			<button class="adm-btn main tap" disabled={pending}>
				{pending ? 'Saving' : problem ? 'Save mine again' : 'Save'}
			</button>
			<button type="button" class="adm-btn tap" onclick={() => edits.useTheirs(key)}>
				{problem ? 'Use theirs' : 'Undo'}
			</button>
		</span>
	{:else if edits.saved[key]}
		<span class="adm-saved" role="status">Saved</span>
	{/if}
	{#if problem}
		<p class="adm-problem" role="alert">{problem.message}</p>
	{/if}
</form>

<style>
	.cell {
		display: flex;
		flex-direction: column;
		gap: 6px;
		min-width: 0;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
</style>
