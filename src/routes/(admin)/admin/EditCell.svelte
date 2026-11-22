<script lang="ts">
	// One editable cell: a dropdown (or a text box), saved with a button so moving through
	// the list with the keyboard never writes to the Sheet by accident. Enter saves a
	// changed cell, Esc puts it back. States: needed, changed, saving, saved, refused.
	import { enhance } from '$app/forms';
	import { rise } from '#lib/motion.js';
	import { Button } from '#lib/components/ui/index.js';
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
		shownValue = (v: string) => v,
		tone = ''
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
		/** Mark the cell as still needed when empty. */
		needed?: boolean;
		shownValue?: (v: string) => string;
		/** Extra class for the control (e.g. a Training level), from the value. */
		tone?: string;
	} = $props();

	let form = $state<HTMLFormElement>();
	const value = $derived(edits.value(key, server));
	const changed = $derived(
		key in edits.drafts && edits.drafts[key] !== edits.expected(key, server)
	);
	const problem = $derived(edits.problems[key]);
	const pending = $derived(!!edits.pending[key]);
	const saved = $derived(!!edits.saved[key] && !changed && !problem);
	const isNeeded = $derived(needed && value === '');
	// Keep the current value choosable even if the Sheet's list no longer has it.
	const opts = $derived(
		options && !options.some((o) => o.value === value)
			? [...options, { value, label: shownValue(value) }]
			: options
	);
	const hintId = $derived(`hint-${key.replace(/[^a-zA-Z0-9-]/g, '-')}`);

	function keys(e: KeyboardEvent) {
		if (e.key === 'Escape' && (changed || problem)) {
			e.preventDefault();
			edits.useTheirs(key);
		} else if (e.key === 'Enter' && (changed || problem) && !pending) {
			e.preventDefault();
			form?.requestSubmit();
		}
	}
</script>

<form
	bind:this={form}
	method="POST"
	{action}
	use:enhance={edits.enhancer(key)}
	class="cell"
	class:is-changed={changed}
	class:is-saved={saved}
	class:is-problem={!!problem}
	class:is-pending={pending}
>
	{#each Object.entries(fields) as [name, v] (name)}
		<input type="hidden" {name} value={v} />
	{/each}
	<input type="hidden" name="expected" value={edits.expected(key, server)} />
	<span class="ctl">
		{#if opts}
			<select
				name="value"
				class="adm-select {tone}"
				class:needed={isNeeded}
				class:changed
				aria-label={label}
				aria-describedby={changed || problem ? hintId : undefined}
				aria-invalid={problem ? 'true' : undefined}
				{value}
				onfocus={() => edits.focus(key, server)}
				onblur={() => edits.blur(key)}
				onchange={(e) => edits.choose(key, e.currentTarget.value)}
				onkeydown={keys}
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
				aria-describedby={changed || problem ? hintId : undefined}
				aria-invalid={problem ? 'true' : undefined}
				maxlength="500"
				{value}
				onfocus={() => edits.focus(key, server)}
				onblur={() => edits.blur(key)}
				oninput={(e) => edits.choose(key, e.currentTarget.value)}
				onkeydown={keys}
			/>
		{/if}
	</span>
	{#if changed || problem}
		<span class="acts" in:rise={{ y: 4, duration: 160 }}>
			<Button type="submit" disabled={pending}>
				{pending ? 'Saving' : problem ? 'Save mine again' : 'Save'}
			</Button>
			<Button type="button" variant="secondary" onclick={() => edits.useTheirs(key)}>
				{problem ? 'Use theirs' : 'Undo'}
			</Button>
		</span>
		<span class="visually-hidden" id={hintId}>Press Enter to save, Escape to undo.</span>
	{:else if saved}
		<span class="adm-saved" role="status" in:rise={{ y: 4 }}>Saved to the Sheet</span>
	{/if}
	{#if problem}
		<p class="adm-problem" role="alert" in:rise>{problem.message}</p>
	{/if}
</form>

<style>
	.cell {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
	}
	.ctl {
		position: relative;
		display: block;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
</style>
