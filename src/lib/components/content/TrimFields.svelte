<script lang="ts">
	// Four worded sliders (Left, Right, Top, Bottom) that trim a picture's edges, 0 to 40
	// percent each. Each shows its value in words beside it. Pass `form` when the sliders sit
	// outside the <form> that saves them.
	let {
		trim = $bindable(),
		form
	}: {
		trim: { left: number; top: number; right: number; bottom: number };
		form?: string;
	} = $props();

	const sides = [
		['left', 'Left'],
		['right', 'Right'],
		['top', 'Top'],
		['bottom', 'Bottom']
	] as const;
</script>

<fieldset>
	<legend>Trim the edges (optional)</legend>
	{#each sides as [k, label] (k)}
		<label>
			<span>{label}</span>
			<input
				type="range"
				min="0"
				max="40"
				step="1"
				name="trim{label}"
				{form}
				bind:value={trim[k]}
			/>
			<span class="pct">{trim[k]}%</span>
		</label>
	{/each}
</fieldset>

<style>
	fieldset {
		border: 0;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-1);
	}
	legend {
		font-weight: var(--w-bold);
		padding: 0;
	}
	label {
		display: grid;
		grid-template-columns: 5rem 1fr 3rem;
		gap: var(--s-3);
		align-items: center;
		min-height: 44px;
	}
	input {
		accent-color: var(--acc);
		min-height: 44px;
	}
	.pct {
		font-variant-numeric: tabular-nums;
		color: var(--ink2);
	}
</style>
