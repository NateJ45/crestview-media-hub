<script lang="ts">
	// Try it: a fader with unity marked (DESIGN.md "Sound desk trainer"). The reading says what
	// the number means in words: Off, Below unity, Unity, Above unity.
	import Card from '#lib/components/ui/Card.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import DeskSlider from './DeskSlider.svelte';
	import {
		FADER_STOPS,
		UNITY_STOP,
		faderDb,
		faderPos,
		faderReading,
		formatFaderDb,
		nearestIndex
	} from '#lib/desk-try.js';

	let { explore }: { explore: (key: string) => string } = $props();

	let index = $state(nearestIndex(FADER_STOPS, faderPos(-12)));
	const db = $derived(faderDb(FADER_STOPS[index]));
	const reading = $derived(faderReading(db));
	const MARKS = [
		{ at: 100, label: '+10' },
		{ at: UNITY_STOP, label: '0 unity' },
		{ at: 50, label: '−10' },
		{ at: 25, label: '−30' },
		{ at: 0, label: 'Off' }
	];

	let typed = $state('');
	function onTyped() {
		const t = typed.trim().toLowerCase().replace('−', '-');
		if (t === 'off') index = 0;
		else if (t !== '' && Number.isFinite(Number(t))) {
			index = nearestIndex(FADER_STOPS, faderPos(Number(t)));
		}
		typed = '';
	}
</script>

<Card title="Fader" sem="desk-fader" link={{ href: explore('fader'), label: 'See it on the desk' }}>
	<div class="tf">
		<p class="tf-ask">Bring the fader to <strong>unity</strong>, then a little below.</p>
		<div class="tf-body">
			<DeskSlider
				kind="fader"
				label="Fader"
				count={FADER_STOPS.length}
				bind:index
				big={10}
				marks={MARKS}
				text={(i) => formatFaderDb(faderDb(FADER_STOPS[i]))}
				spoken={(i) => {
					const d = faderDb(FADER_STOPS[i]);
					return Number.isFinite(d) ? `${formatFaderDb(d)}, ${faderReading(d).word}` : 'Off';
				}}
			/>
			<div class="tf-read">
				<p class="word" aria-live="polite">{reading.word}</p>
				<p class="note">{reading.note}</p>
				<Button
					variant="secondary"
					icon="target"
					disabled={index === UNITY_STOP}
					onclick={() => (index = UNITY_STOP)}
				>
					Back to unity
				</Button>
			</div>
		</div>
		<form class="typed" onsubmit={(e) => (e.preventDefault(), onTyped())}>
			<label for="fader-typed">Type a level</label>
			<input
				id="fader-typed"
				class="input"
				inputmode="decimal"
				placeholder={Number.isFinite(db) ? String(Math.round(db * 10) / 10) : 'off'}
				bind:value={typed}
				onblur={onTyped}
			/>
			<span class="unit">dB, or "off"</span>
		</form>
		<p class="note">
			The numbers are steps, not volume: about 10 dB down sounds roughly half as loud. Unity sits
			three quarters of the way up so there is room above it.
		</p>
	</div>
</Card>

<style>
	.tf {
		display: grid;
		gap: var(--s-3);
		container-type: inline-size;
	}
	.tf-ask,
	.word,
	.note {
		margin: 0;
	}
	.note {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.tf-body {
		display: grid;
		grid-template-columns: minmax(9rem, 11rem) 1fr;
		gap: var(--s-4);
		align-items: center;
	}
	@container (max-width: 17rem) {
		.tf-body {
			grid-template-columns: 1fr;
		}
	}
	.tf-read {
		display: grid;
		gap: var(--s-2);
		align-content: center;
		justify-items: start;
	}
	.word {
		font-weight: var(--w-bold);
		font-size: var(--t-md);
		color: var(--acc);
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
</style>
