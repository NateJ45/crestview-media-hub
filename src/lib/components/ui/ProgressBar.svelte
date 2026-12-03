<script lang="ts">
	// A labelled progress bar (checklists, training, "2 of 4 jobs filled"). The words
	// "3 of 8 done" always show beside the bar. `status` adds a word chip on the right
	// ("Full", "1 open"), coloured by `statusTone` (Asana's status column).
	import Badge from './Badge.svelte';
	import { isZero, zeroWords } from './zero.js';
	let {
		value,
		max,
		label,
		unit = 'done',
		tone,
		status,
		statusTone = 'neutral',
		zero,
		count
	}: {
		value: number;
		max: number;
		label: string;
		unit?: string;
		/** A job colour for the fill (the label must name the job). */
		tone?: 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
		status?: string;
		statusTone?: 'neutral' | 'ok' | 'warn' | 'bad';
		/** Words at zero, in place of the empty track (default: "Not started, 5 to go"). */
		zero?: string;
		/** Words in place of "3 of 8 done" ("37% read"), also read out by screen readers. */
		count?: string;
	} = $props();

	const pct = $derived(max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0);
	const none = $derived(isZero(value, max));
	const noneWords = $derived(zero ?? zeroWords(max, unit));
</script>

<div class="pb">
	<div class="top">
		<span class="label">{label}</span>
		<span class="right">
			{#if status}<Badge tone={statusTone} dot>{status}</Badge>{/if}
			<span class="count" class:none>
				{none ? noneWords : (count ?? `${value} of ${max} ${unit}`)}
			</span>
		</span>
	</div>
	<!-- At zero there is no track to draw: the words say it, and a hidden bar keeps the reading. -->
	<div
		class="track"
		class:visually-hidden={none}
		role="progressbar"
		aria-label={label}
		aria-valuemin={0}
		aria-valuemax={max}
		aria-valuenow={value}
		aria-valuetext={count ?? `${value} of ${max} ${unit}`}
	>
		{#if !none}
			<div
				class="fill"
				class:full={pct === 100 && !tone}
				style:width="{pct}%"
				style:background={tone ? `var(--${tone}solid)` : undefined}
			></div>
		{/if}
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
		font-weight: var(--w-bold);
		color: var(--ink);
	}
	.count {
		color: var(--ink2);
		font-weight: var(--w-semi);
	}
	.count.none {
		font-weight: var(--w-medium);
	}
	.track {
		height: 10px;
		border-radius: var(--r-pill);
		background: var(--sf2);
		box-shadow: var(--ring);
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
