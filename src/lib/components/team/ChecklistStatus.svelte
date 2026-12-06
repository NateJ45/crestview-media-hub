<script lang="ts">
	// The checklist's count, meter and save state, drawn twice by the page and never both at
	// once: `part="pin"` is the sticky strip from 1024px, `part="bar"` the lead of the docked
	// action bar below it (DESIGN.md "Checklist").
	import Icon from '#lib/components/Icon.svelte';
	import StationReady from '#lib/components/console/StationReady.svelte';
	import { SegMeter, StatusChip } from '#lib/components/ui/index.js';
	import type { ComponentProps } from 'svelte';

	let {
		part,
		done,
		total,
		status,
		allDone,
		justDone,
		tone
	}: {
		part: 'pin' | 'bar';
		done: number;
		total: number;
		status: 'saved' | 'saving' | 'queued' | 'idle';
		allDone: boolean;
		justDone: boolean;
		tone?: ComponentProps<typeof SegMeter>['tone'];
	} = $props();

	const words = {
		idle: '',
		saving: 'Saving',
		saved: 'Saved',
		queued: "Saved on this phone. Syncs when you're back online."
	};
</script>

{#if part === 'pin'}
	<div class="pin">
		<SegMeter value={done} max={total} label="Steps done" {tone} />
		<!-- The save state sits on the count's own line, at its end: the badge coming or going
		     never moves the page, and no empty line waits under the meter. -->
		<p class="save" aria-live="polite">
			{#if status === 'saved'}<Icon name="check" size={20} stroke={2.6} />{/if}
			{words[status]}
			{#if allDone}<StationReady settle={justDone} />{/if}
		</p>
	</div>
{:else}
	<span class="barlead">
		<span class="barline">
			<span class="frac">{done} of {total}</span>
			{#if allDone}
				<StationReady settle={justDone} />
			{:else if status === 'saving'}
				<StatusChip state="state-saving" />
			{:else if status === 'queued'}
				<StatusChip state="state-on-phone" detail="Syncs when you're back online" />
			{:else if status === 'saved'}
				<StatusChip state="state-saved" />
			{/if}
		</span>
		<SegMeter value={done} max={total} label="Steps done" hideLabel thin {tone} />
	</span>
{/if}

<style>
	.barlead {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.barline {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		min-width: 0;
	}
	.frac {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink);
		line-height: var(--lh-snug);
	}
	.pin {
		position: sticky;
		top: var(--rail-top, 0px);
		z-index: 2;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: start;
		gap: var(--s-1) var(--s-4);
		padding: var(--s-3) 0;
		background: var(--bg);
	}
	/* Under 1024px the docked bar carries the meter and the state, so the sticky strip goes. */
	@media (max-width: 1023.98px) {
		.pin {
			display: none;
		}
	}
	.save {
		margin: 0;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		color: var(--ink3);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
</style>
