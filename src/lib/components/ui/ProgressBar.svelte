<script lang="ts">
	// A labelled progress bar (checklists, training, "2 of 4 jobs filled"). The words
	// "3 of 8 done" always show beside the bar. `status` adds a word chip on the right
	// ("Full", "1 open"), coloured by `statusTone` (Asana's status column).
	import Badge from './Badge.svelte';
	let {
		value,
		max,
		label,
		unit = 'done',
		tone,
		status,
		statusTone = 'neutral'
	}: {
		value: number;
		max: number;
		label: string;
		unit?: string;
		/** A job colour for the fill (the label must name the job). */
		tone?: 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
		status?: string;
		statusTone?: 'neutral' | 'ok' | 'warn' | 'bad';
	} = $props();

	const pct = $derived(max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0);
</script>

<div class="pb">
	<div class="top">
		<span class="label">{label}</span>
		<span class="right">
			{#if status}<Badge tone={statusTone} dot>{status}</Badge>{/if}
			<span class="count">{value} of {max} {unit}</span>
		</span>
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
	.right {
		display: inline-flex;
		align-items: center;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--s-2) var(--s-3);
	}
	.top {
		display: flex;
		align-items: center;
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
		background: var(--well);
		box-shadow:
			var(--well-shadow),
			inset 0 0 0 1px var(--ln);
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
