<script lang="ts">
	// The sound desk trainer's Try it mode (DESIGN.md "Sound desk trainer"): three practice
	// controls in signal order, gain, EQ and fader. No sound: they teach by what the meter, the
	// curve and the words do. Each card links to the same control in Explore.
	import TryGain from './TryGain.svelte';
	import TryEq from './TryEq.svelte';
	import TryFader from './TryFader.svelte';

	const explore = (key: string) => `/my/learn/desk?c=${encodeURIComponent(key)}`;
</script>

<div class="try">
	<div class="gain"><TryGain {explore} /></div>
	<div class="eq"><TryEq {explore} /></div>
	<div class="fader"><TryFader {explore} /></div>
</div>

<style>
	.try {
		display: grid;
		gap: var(--gutter);
		grid-template-areas: 'gain' 'eq' 'fader';
	}
	.try > div {
		min-width: 0;
		display: grid;
	}
	.gain {
		grid-area: gain;
	}
	.eq {
		grid-area: eq;
	}
	.fader {
		grid-area: fader;
	}
	@media (min-width: 760px) {
		.try {
			grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
			grid-template-areas: 'gain fader' 'eq eq';
		}
	}
	@media (min-width: 1280px) {
		.try {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1.6fr) minmax(0, 1fr);
			grid-template-areas: 'gain eq fader';
		}
	}
</style>
