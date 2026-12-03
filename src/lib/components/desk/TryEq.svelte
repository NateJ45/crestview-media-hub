<script lang="ts">
	// Try it: a four-band EQ (DESIGN.md "Sound desk trainer"). Pick a band, move its frequency,
	// gain and width, and the curve redraws. Every band is also said in words below the curve,
	// which is the curve's text version.
	import Card from '#lib/components/ui/Card.svelte';
	import Segmented from '#lib/components/ui/Segmented.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import DeskSlider from './DeskSlider.svelte';
	import {
		EQ_BAND_NAMES,
		EQ_DRAW_RANGE,
		EQ_GAIN_STOPS,
		EQ_START,
		FREQ_STOPS,
		Q_STOPS,
		bandSummary,
		boostAdvice,
		curvePath,
		formatGainDb,
		formatHz,
		nearestIndex,
		regionFor,
		widthWord,
		xForFreq,
		yForDb,
		type EqBand
	} from '#lib/desk-try.js';

	let { explore }: { explore: (key: string) => string } = $props();

	type Pick = { f: number; g: number; q: number };
	const start = (): Pick[] =>
		EQ_START.map((b) => ({
			f: nearestIndex(FREQ_STOPS, b.freq),
			g: nearestIndex(EQ_GAIN_STOPS, b.gain),
			q: nearestIndex(Q_STOPS, b.q)
		}));
	let picks: Pick[] = $state(start());
	let current = $state('0');
	const bi = $derived(Number(current));

	const bands: EqBand[] = $derived(
		picks.map((p) => ({ freq: FREQ_STOPS[p.f], gain: EQ_GAIN_STOPS[p.g], q: Q_STOPS[p.q] }))
	);
	const flat = $derived(bands.every((b) => b.gain === 0));
	const advice = $derived(boostAdvice(bands));

	const W = 600;
	const H = 220;
	const path = $derived(curvePath(bands, W, H));
	const GRID_HZ = [100, 1000, 10000];
	const GRID_DB = [-12, -6, 6, 12];
	const WORDS = [
		{ f: 50, word: 'rumble' },
		{ f: 330, word: 'muddy' },
		{ f: 700, word: 'boxy' },
		{ f: 3600, word: 'harsh' },
		{ f: 15000, word: 'airy' }
	];
</script>

<Card title="EQ" sem="desk-eq" link={{ href: explore('eq-band'), label: 'See it on the desk' }}>
	<div class="te">
		<p class="te-ask">
			Each band lifts or cuts one part of the sound. <Icon name="bulb" size={16} />
			<strong>Cut before you boost:</strong> take away what is in the way first.
		</p>

		<div class="plot">
			<svg viewBox="0 0 {W} {H}" preserveAspectRatio="none" aria-hidden="true">
				{#each GRID_HZ as hz (hz)}
					<line class="grid" x1={xForFreq(hz, W)} x2={xForFreq(hz, W)} y1="0" y2={H} />
				{/each}
				{#each GRID_DB as db (db)}
					<line class="grid" x1="0" x2={W} y1={yForDb(db, H)} y2={yForDb(db, H)} />
				{/each}
				<line class="zero" x1="0" x2={W} y1={H / 2} y2={H / 2} />
				<path class="curve" d={path} vector-effect="non-scaling-stroke" />
			</svg>
			{#each bands as b, i (i)}
				<span
					class="dot"
					class:on={i === bi}
					style:left="{(xForFreq(b.freq, W) / W) * 100}%"
					style:top="{(yForDb(b.gain, H) / H) * 100}%"
					aria-hidden="true"
				>
					{i + 1}
				</span>
			{/each}
			<span class="db db-top" aria-hidden="true">+{EQ_DRAW_RANGE}</span>
			<span class="db db-bot" aria-hidden="true">−{EQ_DRAW_RANGE}</span>
		</div>
		<div class="axis" aria-hidden="true">
			{#each WORDS as w (w.word)}
				<span class:minor={w.word === 'boxy'} style:left="{(xForFreq(w.f, W) / W) * 100}%">
					{w.word}
				</span>
			{/each}
		</div>

		<Segmented
			name="eq-band"
			legend="Which band"
			options={EQ_BAND_NAMES.map((n, i) => ({ value: String(i), label: `${i + 1} ${n}` }))}
			bind:value={current}
		/>

		<div class="knobs">
			<DeskSlider
				label="Frequency"
				short="{EQ_BAND_NAMES[bi]} frequency"
				count={FREQ_STOPS.length}
				bind:index={picks[bi].f}
				big={6}
				text={(i) => `${formatHz(FREQ_STOPS[i])}, ${regionFor(FREQ_STOPS[i]).name}`}
				spoken={(i) =>
					`Band ${bi + 1}: ${formatHz(FREQ_STOPS[i])}, ${regionFor(FREQ_STOPS[i]).name}`}
			/>
			<DeskSlider
				label="Gain"
				short="{EQ_BAND_NAMES[bi]} gain"
				count={EQ_GAIN_STOPS.length}
				bind:index={picks[bi].g}
				big={6}
				text={(i) => (EQ_GAIN_STOPS[i] === 0 ? '0 dB, flat' : formatGainDb(EQ_GAIN_STOPS[i]))}
				spoken={(i) =>
					`Band ${bi + 1} gain ${EQ_GAIN_STOPS[i] === 0 ? '0 dB, flat' : formatGainDb(EQ_GAIN_STOPS[i])}`}
			/>
			<DeskSlider
				label="Width"
				short="{EQ_BAND_NAMES[bi]} width"
				count={Q_STOPS.length}
				bind:index={picks[bi].q}
				big={3}
				text={(i) => `${widthWord(Q_STOPS[i])} (Q ${Q_STOPS[i]})`}
			/>
		</div>

		<ol class="said" aria-label="What the EQ is doing">
			{#each bands as b, i (i)}
				<li class:on={i === bi}>
					<span class="n">{i + 1}</span>
					<span><strong>{EQ_BAND_NAMES[i]}.</strong> {bandSummary(b)}</span>
				</li>
			{/each}
		</ol>
		<p class="advice" aria-live="polite">
			{#if advice}<Icon name="bulb" size={16} /> {advice}{/if}
		</p>
		<div>
			<Button variant="secondary" icon="history" disabled={flat} onclick={() => (picks = start())}>
				Flat again
			</Button>
		</div>
	</div>
</Card>

<style>
	.te {
		display: grid;
		gap: var(--s-3);
		container-type: inline-size;
	}
	.te-ask,
	.advice {
		margin: 0;
	}
	.te-ask :global(svg),
	.advice :global(svg) {
		vertical-align: -3px;
		color: var(--warn);
	}
	.advice:empty {
		display: none;
	}
	.plot {
		position: relative;
		height: clamp(9rem, 36cqi, 15rem);
		border-radius: var(--r-sm);
		background: var(--well);
		box-shadow: var(--well-shadow);
	}
	.plot svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.grid {
		stroke: var(--ctl);
		stroke-width: 1;
		opacity: 0.35;
		vector-effect: non-scaling-stroke;
	}
	.zero {
		stroke: var(--ink3);
		stroke-width: 1;
		vector-effect: non-scaling-stroke;
	}
	.curve {
		fill: none;
		stroke: var(--acc);
		stroke-width: 3;
		stroke-linejoin: round;
	}
	.dot {
		position: absolute;
		width: 22px;
		height: 22px;
		margin: -11px 0 0 -11px; /* raw-ok: centres the 22px handle on its point */
		border-radius: 50%;
		display: grid;
		place-items: center;
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		background: var(--sf);
		color: var(--ink2);
		border: 2px solid var(--ctl);
	}
	.dot.on {
		background: var(--acc);
		color: var(--sf);
		border-color: var(--acc);
	}
	.db {
		position: absolute;
		left: var(--s-1h);
		font-size: var(--t-xs);
		color: var(--ink3);
	}
	.db-top {
		top: var(--s-1);
	}
	.db-bot {
		bottom: var(--s-1);
	}
	.axis {
		position: relative;
		height: 1.4em;
		margin-top: calc(var(--s-1h) * -1);
		font-size: var(--t-xs);
		color: var(--ink2);
	}
	.axis span {
		position: absolute;
		transform: translateX(-50%);
		white-space: nowrap;
	}
	.axis span:first-child {
		transform: none;
	}
	.axis span:last-child {
		transform: translateX(-100%);
	}
	/* A narrow card keeps the words apart: "boxy" sits too close to "muddy". */
	@container (max-width: 26rem) {
		.axis .minor {
			display: none;
		}
	}
	.knobs {
		display: grid;
		gap: var(--s-3);
	}
	@container (min-width: 40rem) {
		.knobs {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: var(--s-5);
		}
	}
	.said {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-1h);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.said li {
		display: flex;
		gap: var(--s-2);
		align-items: baseline;
	}
	.said li.on {
		color: var(--ink);
	}
	.n {
		flex: none;
		width: 1.5em;
		height: 1.5em;
		border-radius: 50%;
		display: inline-grid;
		place-items: center;
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		border: 1.5px solid var(--ctl);
	}
	.said li.on .n {
		background: var(--acc);
		color: var(--sf);
		border-color: var(--acc);
	}
	@media (prefers-reduced-motion: no-preference) {
		.dot {
			transition:
				left var(--dur-swap) var(--ease-out),
				top var(--dur-swap) var(--ease-out);
		}
	}
</style>
