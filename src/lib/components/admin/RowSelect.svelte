<script lang="ts">
	// A compact select that lives on a table row and saves at once (Roster; the same look as
	// `AccessSelect`). The page owns saving: `onpick` gets the new value, the toast and Undo are
	// the page's. Sizes are the density tokens.
	let {
		value,
		options,
		label,
		busy = false,
		on = false,
		wide = false,
		onpick
	}: {
		value: string;
		options: { value: string; label: string }[];
		/** The spoken label, naming the person and the field. */
		label: string;
		busy?: boolean;
		/** Ink the value darker (a positive state such as On rota). */
		on?: boolean;
		/** A longer value (services): room for the whole phrase. */
		wide?: boolean;
		onpick: (value: string) => void;
	} = $props();
</script>

<select
	class="input pick"
	class:on
	class:wide
	aria-label={label}
	{value}
	disabled={busy}
	onchange={(e) => onpick((e.currentTarget as HTMLSelectElement).value)}
>
	{#each options as o (o.value)}
		<option value={o.value}>{o.label}</option>
	{/each}
</select>

<style>
	.pick {
		width: 100%;
		min-width: 8rem;
		min-height: var(--btn-h);
		padding-left: var(--s-3);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.pick.wide {
		min-width: 16rem;
	}
	.pick.on {
		color: var(--ink);
		font-weight: var(--w-medium);
	}
	.pick:disabled {
		cursor: progress;
	}
</style>
