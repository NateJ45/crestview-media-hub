<script lang="ts">
	// A labelled progress bar (checklists, training, "2 of 4 jobs filled"). The words
	// "3 of 8 done" always show beside the bar.
	let {
		value,
		max,
		label,
		unit = 'done',
		tone
	}: {
		value: number;
		max: number;
		label: string;
		unit?: string;
		/** A job colour for the fill (the label must name the job). */
		tone?: 'sound' | 'pp' | 'stream' | 'cam';
	} = $props();

	const pct = $derived(max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0);
</script>

<div class="pb">
	<div class="top">
		<span class="label">{label}</span>
		<span class="count">{value} of {max} {unit}</span>
	</div>
	<div
		class="track"
		role="progressbar"
		aria-label={label}
		aria-valuemin={0}
		aria-valuemax={max}
		aria-valuenow={value}
		aria-valuetext="{value} of {max} {unit}"
	>
		<div
			class="fill"
			class:full={pct === 100 && !tone}
			style:width="{pct}%"
			style:background={tone ? `var(--${tone}solid)` : undefined}
		></div>
	</div>
</div>

<style>
	.pb {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.top {
		display: flex;
		justify-content: space-between;
		gap: var(--s-3);
		font-size: var(--t-sm);
	}
	.label {
		font-weight: 700;
		color: var(--ink);
	}
	.count {
		color: var(--ink2);
		font-weight: 600;
	}
	.track {
		height: 10px;
		border-radius: var(--r-pill);
		background: var(--sf2);
		box-shadow: inset 0 0 0 1px var(--ln);
		overflow: hidden;
	}
	.fill {
		height: 100%;
		border-radius: inherit;
		background: var(--sky);
		transition: width var(--dur-3) var(--ease-out);
	}
	.fill.full {
		background: var(--ok);
	}
</style>
