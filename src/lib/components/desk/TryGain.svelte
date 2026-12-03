<script lang="ts">
	// Try it: gain with a meter (DESIGN.md "Sound desk trainer"). Pick a voice, turn the knob, and
	// the meter reads Too quiet, Healthy, Too hot or Clipping, always as a word beside the colour.
	import Card from '#lib/components/ui/Card.svelte';
	import Segmented from '#lib/components/ui/Segmented.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import DeskSlider from './DeskSlider.svelte';
	import {
		GAIN_SOURCES,
		GAIN_STOPS,
		METER_FLOOR,
		QUIET_BELOW,
		HOT_ABOVE,
		gainReading,
		meterFraction,
		nearestIndex
	} from '#lib/desk-try.js';

	let { explore }: { explore: (key: string) => string } = $props();

	let sourceId = $state(GAIN_SOURCES[0].id);
	let index = $state(nearestIndex(GAIN_STOPS, 14));
	const source = $derived(GAIN_SOURCES.find((s) => s.id === sourceId) ?? GAIN_SOURCES[0]);
	const gain = $derived(GAIN_STOPS[index]);
	const reading = $derived(gainReading(source.peak, gain));
	const fmt = (db: number) => (db > 0 ? `+${db} dB` : db < 0 ? `−${-db} dB` : '0 dB');
	const ICON = { quiet: 'info', healthy: 'check', hot: 'alert' } as const;

	const SCALE = [-48, -36, -24, -12, -6, 0];
	const pct = (db: number) => `${meterFraction(db) * 100}%`;

	let typed = $state('');
	function onTyped() {
		const n = Number(typed.replace('−', '-'));
		if (typed.trim() !== '' && Number.isFinite(n)) index = nearestIndex(GAIN_STOPS, n);
		typed = '';
	}
</script>

<Card title="Gain" sem="desk-gain" link={{ href: explore('gain'), label: 'See it on the desk' }}>
	<div class="tg">
		<p class="tg-ask">
			Turn the gain until the loudest moments read <strong>Healthy</strong>, then try another voice.
		</p>
		<Segmented
			name="gain-source"
			legend="Who is speaking"
			options={GAIN_SOURCES.map((s) => ({ value: s.id, label: s.short }))}
			bind:value={sourceId}
		/>
		<p class="tg-who">{source.label}</p>

		<div class="tg-body">
			<DeskSlider
				kind="knob"
				label="Gain"
				count={GAIN_STOPS.length}
				bind:index
				big={6}
				text={(i) => fmt(GAIN_STOPS[i])}
				spoken={(i) => `${fmt(GAIN_STOPS[i])}, ${gainReading(source.peak, GAIN_STOPS[i]).word}`}
			/>

			<div class="meter-wrap">
				<p class="state state-{reading.zone}">
					<Icon name={ICON[reading.zone]} size={18} />
					<span>{reading.word}</span>
				</p>
				<div
					class="meter"
					role="img"
					aria-label="Meter: loudest moments {Math.round(
						reading.peak
					)} dB below the top light, {reading.word}"
				>
					<div class="zone zone-hot" style:left={pct(HOT_ABOVE)} style:right="0"></div>
					<div
						class="zone zone-ok"
						style:left={pct(QUIET_BELOW)}
						style:right="calc(100% - {pct(HOT_ABOVE)})"
					></div>
					<div class="bar body" style:width={pct(reading.body)}></div>
					<div class="bar peak state-{reading.zone}" style:width={pct(reading.peak)}></div>
					<div class="top" class:on={reading.clipping}><span>Top</span></div>
				</div>
				<div class="scale" aria-hidden="true">
					{#each SCALE as db (db)}
						<span class:minor={db === -36 || db === -6} style:left={pct(db)}>{db}</span>
					{/each}
				</div>
				<p class="legend">
					<span class="key key-peak"></span> Loudest moments
					<span class="key key-body"></span> Most of the time
					<span class="key key-ok"></span> Healthy zone
				</p>
				<p class="advice" aria-live="polite">{reading.advice}</p>
			</div>
		</div>

		<form class="typed" onsubmit={(e) => (e.preventDefault(), onTyped())}>
			<label for="gain-typed">Type a gain</label>
			<input
				id="gain-typed"
				class="input"
				inputmode="numeric"
				placeholder={String(gain)}
				bind:value={typed}
				onblur={onTyped}
			/>
			<span class="unit">dB, from {GAIN_STOPS[0]} to {GAIN_STOPS.at(-1)}</span>
		</form>
		<p class="note">
			Practice numbers only: the meter floor here is {METER_FLOOR} dB and real voices move about.
		</p>
	</div>
</Card>

<style>
	.tg {
		display: grid;
		gap: var(--s-3);
		container-type: inline-size;
	}
	.tg-ask,
	.tg-who,
	.note,
	.advice,
	.legend {
		margin: 0;
	}
	.tg-who,
	.note,
	.legend {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.note {
		color: var(--ink3);
	}
	.tg-body {
		display: grid;
		gap: var(--s-4);
	}
	@container (min-width: 30rem) {
		.tg-body {
			grid-template-columns: auto 1fr;
			align-items: center;
		}
	}
	.meter-wrap {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	.state {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		margin: 0;
		font-weight: var(--w-bold);
		font-size: var(--t-md);
	}
	.state-quiet {
		color: var(--ink2);
	}
	.state-healthy {
		color: var(--acc);
	}
	.state-hot {
		color: var(--warn);
	}
	.meter {
		position: relative;
		height: 28px;
		border-radius: var(--r-xs);
		background: var(--well);
		box-shadow: var(--well-shadow);
		overflow: hidden;
	}
	.zone {
		position: absolute;
		top: 0;
		bottom: 0;
	}
	.zone-ok {
		background: var(--accbg);
		border-inline: 1px dashed var(--acc);
	}
	.zone-hot {
		background: var(--warnbg);
	}
	.bar {
		position: absolute;
		left: 0;
		border-radius: 0 var(--r-hair) var(--r-hair) 0;
	}
	.body {
		top: 7px; /* raw-ok: insets the bar inside the meter picture */
		bottom: 7px; /* raw-ok: insets the bar inside the meter picture */
		background: var(--ink3);
		opacity: 0.55;
	}
	.peak {
		top: 11px; /* raw-ok: insets the bar inside the meter picture */
		bottom: 11px; /* raw-ok: insets the bar inside the meter picture */
		background: currentColor;
	}
	.peak.state-quiet {
		color: var(--ink2);
	}
	.top {
		position: absolute;
		right: 0;
		top: 0;
		bottom: 0;
		width: 34px;
		display: grid;
		place-items: center;
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		color: var(--ink3);
		border-left: 1px solid var(--ctl);
	}
	.top.on {
		background: var(--warn);
		color: var(--sf);
	}
	.scale {
		position: relative;
		height: 1.25em;
		margin-right: 34px; /* raw-ok: the width of the peak cell beside it */
		font-size: var(--t-xs);
		color: var(--ink3);
		font-variant-numeric: tabular-nums;
	}
	.scale span {
		position: absolute;
		transform: translateX(-50%);
	}
	@container (max-width: 22rem) {
		.scale .minor {
			display: none;
		}
	}
	.scale span:last-child {
		transform: translateX(-100%);
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2h);
	}
	.key {
		display: inline-block;
		width: 14px;
		height: 6px;
		border-radius: var(--r-hair);
		margin-right: calc(var(--s-1) * -1);
	}
	.key-peak {
		background: var(--ink2);
	}
	.key-body {
		background: var(--ink3);
		opacity: 0.55;
	}
	.key-ok {
		background: var(--accbg);
		outline: 1px dashed var(--acc);
	}
	.typed {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	.typed label {
		font-weight: var(--w-semi);
	}
	.typed input {
		width: 5.5rem;
	}
	.unit {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	@media (prefers-reduced-motion: no-preference) {
		.bar,
		.top {
			transition:
				width var(--dur-swap) var(--ease-out),
				background-color var(--dur-swap) var(--ease-out);
		}
	}
</style>
