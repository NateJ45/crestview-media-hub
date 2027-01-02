<script lang="ts">
	// A select that saves the moment a choice is made (DESIGN.md "Quick controls"), for five choices
	// or more or for long words; fewer and shorter is a `QuickPick`. It reads as plain text with a
	// chevron until it is pointed at, so a list of them stays calm. The parent owns saving
	// (`quickSave`) and hands back the new `value`. A stored value the list no longer offers is kept
	// as its own choice, so opening the control never changes it.
	let {
		options,
		value,
		label,
		id,
		busy = false,
		onpick
	}: {
		options: readonly { value: string; label: string }[];
		value: string;
		/** The spoken name, naming whose it is. Leave it out when a `<label for={id}>` names it. */
		label?: string;
		id?: string;
		busy?: boolean;
		onpick: (value: string) => void;
	} = $props();

	const all = $derived(
		options.some((o) => o.value === value) ? options : [{ value, label: value }, ...options]
	);
</script>

<select
	class="input qs"
	{id}
	aria-label={label}
	{value}
	disabled={busy}
	onchange={(e) => onpick(e.currentTarget.value)}
>
	{#each all as o (o.value)}
		<option value={o.value}>{o.label}</option>
	{/each}
</select>

<style>
	.qs {
		width: 14rem;
		max-width: 100%;
		min-height: var(--btn-h);
		padding-left: var(--s-3);
		border-color: var(--ln2);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		text-overflow: ellipsis;
		cursor: pointer;
	}
	/* As wide as what is chosen, not as the longest choice. */
	@supports (field-sizing: content) {
		.qs {
			width: auto;
			field-sizing: content;
		}
	}
	@media (hover: hover) {
		.qs:hover {
			border-color: var(--ctl);
		}
	}
	.qs:disabled {
		cursor: progress;
	}
</style>
