<script lang="ts">
	// One editable cell: a dropdown (or a text box), saved with a button so moving through
	// the list with the keyboard never writes to the Sheet by accident. Enter saves a
	// changed cell, Esc puts it back. States: needed, changed, saving, saved, refused.
	// Its look is in the leaders' stylesheet, which loads by itself only under /admin. The cell is
	// drawn on the team's pages too ("Edit the schedule"), so it brings the sheet with it.
	import '../../../routes/(admin)/admin/admin.css';
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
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
		tone = '',
		onsaved,
		autosave = false
	}: {
		/** Called after the change went in, with what was written, what it replaced and, for a place,
		 *  who hears of it ('' nothing to say: told.ts). */
		onsaved?: (wrote: string, was: string, told: string) => void;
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
		options?: { value: string; label: string; group?: string }[] | null;
		/** Mark the cell as still needed when empty. */
		needed?: boolean;
		shownValue?: (v: string) => string;
		/** Extra class for the control (e.g. a Training level), from the value. */
		tone?: string;
		/** Save the moment a choice is made (no Save button); a refusal still shows its buttons. */
		autosave?: boolean;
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
	// Options that name a group are drawn under it; the rest lead the list as they are.
	const grouped = $derived.by(() => {
		const loose: NonNullable<typeof opts> = [];
		const groups: { name: string; items: NonNullable<typeof opts> }[] = [];
		for (const o of opts ?? []) {
			if (!o.group) loose.push(o);
			else {
				const g = groups.find((x) => x.name === o.group);
				if (g) g.items.push(o);
				else groups.push({ name: o.group, items: [o] });
			}
		}
		return { loose, groups };
	});
	const submit: SubmitFunction = (input) => {
		const was = edits.expected(key, server);
		const wrote = String(input.formData.get('value') ?? '');
		const after = edits.enhancer(key)(input);
		return async (o) => {
			const done = await after;
			if (typeof done === 'function') await done(o);
			if (o.result.type === 'success') onsaved?.(wrote, was, String(o.result.data?.told ?? ''));
		};
	};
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
	use:enhance={submit}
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
				onchange={(e) => {
					edits.choose(key, e.currentTarget.value);
					if (autosave) queueMicrotask(() => form?.requestSubmit());
				}}
				onkeydown={keys}
			>
				{#each grouped.loose as o (o.value)}
					<option value={o.value}>{o.label}</option>
				{/each}
				{#each grouped.groups as g (g.name)}
					<optgroup label={g.name}>
						{#each g.items as o (o.value)}
							<option value={o.value}>{o.label}</option>
						{/each}
					</optgroup>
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
		<span class="adm-saved" role="status" in:rise={{ y: 4 }}>Saved</span>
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
