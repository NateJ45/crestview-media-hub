<script lang="ts">
	// Push to talk: hold to speak (pointer, touch, or Space and Enter while it has focus; Space also
	// works from anywhere on desktop that does not take the key, in voice-client). The state is a word
	// and a solid fill, never a pulse or a sound. At least 44px tall.
	import Icon from '../Icon.svelte';
	import { voice } from '#lib/voice-client.svelte.js';
	import { keyLabel } from '#lib/voice.js';

	let {
		compact = false,
		big = false,
		iconOnly = false
	}: {
		compact?: boolean;
		/** The phone's voice bar in a crew room: full width and taller. */
		big?: boolean;
		/** The composer's voice slot: the waveform alone, its words for screen readers. */
		iconOnly?: boolean;
	} = $props();

	const down = (e: PointerEvent) => {
		if (e.button !== 0) return;
		(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
		voice.talk(true);
	};
	const up = () => voice.talk(false);
	const key = (e: KeyboardEvent, on: boolean) => {
		if (e.key !== 'Enter' && e.code !== 'Space') return;
		if (on && e.repeat) return;
		e.preventDefault();
		voice.talk(on);
	};
</script>

<button
	type="button"
	class="talk"
	class:compact
	class:big
	class:icon={iconOnly}
	aria-label={iconOnly ? (voice.talking ? 'Talking' : 'Hold to talk') : undefined}
	class:on={voice.talking}
	aria-pressed={voice.talking}
	data-voice-talk
	onpointerdown={down}
	onpointerup={up}
	onpointercancel={up}
	onlostpointercapture={up}
	onkeydown={(e) => key(e, true)}
	onkeyup={(e) => key(e, false)}
	oncontextmenu={(e) => e.preventDefault()}
>
	<Icon name={iconOnly ? 'waveform' : 'mic'} size={iconOnly ? 20 : 18} stroke={2.2} />
	{#if !iconOnly}<span>{voice.talking ? 'Talking' : 'Hold to talk'}</span>{/if}
	{#if !compact && !iconOnly && !big && voice.prefs.key}<kbd class="kbd-only">
			{keyLabel(voice.prefs.key)}
		</kbd>{/if}
</button>

<style>
	.talk {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-4);
		border: 0;
		border-radius: var(--r-btn);
		background: var(--sf2);
		box-shadow: var(--ring-firm);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		cursor: pointer;
	}
	.talk.on {
		background: var(--btn);
		box-shadow: none;
		color: var(--btnink);
	}
	.talk:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-2);
	}
	.compact {
		padding: 0 var(--s-3);
	}
	.big {
		width: 100%;
		min-height: var(--s-12);
		font-size: var(--t-base);
	}
	.icon {
		min-width: var(--tap);
		padding: 0;
		border-radius: var(--r-pill);
	}
	kbd {
		padding: 0 var(--s-1);
		border-radius: var(--r-xs);
		background: var(--card);
		font-size: var(--t-xs);
		font-weight: var(--w-medium);
	}
	@media (prefers-reduced-motion: no-preference) {
		.talk {
			transition:
				background var(--dur-1) var(--ease-out),
				color var(--dur-1) var(--ease-out);
		}
	}
</style>
