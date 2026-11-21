<script lang="ts">
	// A labelled form field: label above, hint under the label, error under the input.
	// Without children it renders a text input bound to `value`. With children, pass
	// your own control and spread the attributes it is given:
	//   <Field label="Notes" id="n">{#snippet children(a)}<textarea class="input" {...a}></textarea>{/snippet}</Field>
	import type { Snippet } from 'svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';

	type ControlAttrs = {
		id: string;
		'aria-describedby': string | undefined;
		'aria-invalid': 'true' | undefined;
	};

	let {
		label,
		id,
		hint,
		error,
		value = $bindable(''),
		children,
		...rest
	}: {
		label: string;
		id: string;
		hint?: string;
		error?: string | null;
		value?: string;
		children?: Snippet<[ControlAttrs]>;
	} & Omit<HTMLInputAttributes, 'value' | 'children'> = $props();

	const attrs = $derived<ControlAttrs>({
		id,
		'aria-describedby':
			[hint ? `${id}-hint` : '', error ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined,
		'aria-invalid': error ? 'true' : undefined
	});
</script>

<div class="field">
	<label class="label" for={id}>{label}</label>
	{#if hint}<p class="hint" id="{id}-hint">{hint}</p>{/if}
	{#if children}
		{@render children(attrs)}
	{:else}
		<input class="input" bind:value {...attrs} {...rest} />
	{/if}
	{#if error}<p class="err" id="{id}-err">{error}</p>{/if}
</div>

<style>
	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
		min-width: 0;
	}
	.label {
		font-size: var(--t-base);
		font-weight: 700;
		color: var(--ink);
	}
	.hint {
		font-size: var(--t-sm);
		color: var(--ink2);
		margin-top: -2px;
	}
	.err {
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--bad);
	}
</style>
