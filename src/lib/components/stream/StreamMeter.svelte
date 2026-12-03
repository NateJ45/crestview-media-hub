<script lang="ts">
	// The stream trainer's audio meter: how loud the sound desk's feed is on its way into the
	// stream. Always a word beside the bar; the bar moves only without reduced motion, and the
	// top zone is marked "Too loud" in words, never by red alone.
	import Icon from '../Icon.svelte';
	import type { MeterState } from '#lib/content/stream-trainer.js';

	let { state }: { state: MeterState | 'off' } = $props();

	const WORDS: Record<MeterState | 'off', string> = {
		off: 'Not checked yet',
		good: 'Good level',
		quiet: 'Too quiet',
		clipping: 'Too loud',
		silent: 'No sound'
	};
</script>

<div class="meter s-{state}">
	<p class="word"><Icon name="mic" size={16} /> Sound in: <strong>{WORDS[state]}</strong></p>
	<div class="bar" aria-hidden="true">
		<span class="zone">Too loud</span>
		<span class="fill"></span>
	</div>
</div>

<style>
	.meter {
		/* The pretend picture keeps its own palette; the hub tokens do not apply to it. */
		display: grid;
		gap: var(--s-1h);
		min-width: 0;
	}
	.word {
		display: flex;
		align-items: center;
		gap: var(--s-1h);
		margin: 0;
		font-size: var(--t-sm);
		color: var(--faceink);
	}
	.bar {
		position: relative;
		height: 14px;
		border-radius: var(--r-hair);
		background: color-mix(in srgb, var(--white) 12%, transparent);
		overflow: hidden;
	}
	.zone {
		position: absolute;
		inset: 0 0 0 85%;
		display: grid;
		place-items: center;
		background: repeating-linear-gradient(
			135deg,
			color-mix(in srgb, var(--white) 19%, transparent) 0 3px,
			transparent 3px 6px
		);
		font-size: 0;
	}
	.fill {
		position: absolute;
		inset: 0 auto 0 0;
		width: 0;
		background: var(--game-sky);
		transform-origin: left;
	}
	.s-good .fill {
		width: 70%;
	}
	.s-quiet .fill {
		width: 18%;
	}
	.s-clipping .fill {
		width: 100%;
		background: var(--warn);
	}
	.s-silent .fill,
	.s-off .fill {
		width: 0;
	}
	@media (prefers-reduced-motion: no-preference) {
		.s-good .fill,
		.s-quiet .fill,
		.s-clipping .fill {
			animation: dance 1.1s ease-in-out infinite alternate;
		}
	}
	@keyframes dance {
		0% {
			transform: scaleX(0.75);
		}
		40% {
			transform: scaleX(1);
		}
		70% {
			transform: scaleX(0.85);
		}
		100% {
			transform: scaleX(0.95);
		}
	}
</style>
