<script lang="ts">
	// "What if": two sliders (team size, people needed a Sunday) and each person's share, worked
	// out in the browser with whatIfShare. The result is announced politely as it changes.
	import { untrack } from 'svelte';
	import { PACE_TONE, PACE_WORDS, paceOf, whatIfShare } from '#lib/rota-health.js';
	import './health.css';

	let { teamSize, perSunday, awayRate }: { teamSize: number; perSunday: number; awayRate: number } =
		$props();

	const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
	let size = $state(clamp(untrack(() => teamSize) || 12, 6, 22));
	let need = $state(clamp(untrack(() => perSunday) || 5, 4, 6));
	const away = $derived(awayRate > 0 ? awayRate : 0.05);
	const share = $derived(whatIfShare(size, need, away));
	const pace = $derived(paceOf(share));
	// Never red for a share of Sundays: the word says the pace, as in the load chart above.
	const tone = { info: 'var(--sky)', warn: 'var(--warn)', bad: 'var(--warn)' };
</script>

<p class="hl-reading">
	Move the sliders to see each person's share with a different team. It uses the real away rate, or
	5% when there is none.
</p>
<div class="whatif">
	<label class="range" for="wi-size">
		<span>Team size <strong>{size}</strong></span>
		<input
			id="wi-size"
			type="range"
			min="6"
			max="22"
			step="1"
			bind:value={size}
			aria-valuetext="{size} people"
		/>
	</label>
	<label class="range" for="wi-need">
		<span>People needed a Sunday <strong>{need}</strong></span>
		<input
			id="wi-need"
			type="range"
			min="4"
			max="6"
			step="1"
			bind:value={need}
			aria-valuetext="{need} people"
		/>
	</label>
	<output class="result" for="wi-size wi-need" aria-live="polite">
		<span class="big">{Math.round(share * 100)}%</span>
		<span>of Sundays each, about {Math.round(52 * share)} Sundays a year.</span>
		<span class="pace hl-with-sw">
			<i class="hl-sw round" style:background={tone[PACE_TONE[pace]]}></i>{PACE_WORDS[pace]}
		</span>
	</output>
</div>

<style>
	.whatif {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.range {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		color: var(--ink2);
	}
	.range strong {
		color: var(--ink);
		font-variant-numeric: tabular-nums;
		margin-left: var(--s-1);
	}
	.range input {
		width: 100%;
		min-height: var(--btn-h-sm);
		accent-color: var(--acc);
	}
	.result {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-1) var(--s-2);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink2);
	}
	.big {
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		color: var(--ink);
		font-variant-numeric: tabular-nums;
	}
	.pace {
		flex-basis: 100%;
		color: var(--ink);
		font-weight: var(--w-semi);
	}
</style>
