<script lang="ts">
	// "It has left the building": what a viewer at home sees on Subsplash, a little behind the
	// room both ways (`farEnd` in #lib/stream-trainer). A drawn phone, never the real service.
	import Icon from '../Icon.svelte';
	import StreamScene from './StreamScene.svelte';
	import { FAR_END, type PictureState, type SceneId } from '#lib/content/stream-trainer.js';
	import type { FarEnd } from '#lib/stream-trainer.js';

	let {
		state,
		scene = 'holding',
		picture = 'good',
		closing = false,
		lit = false,
		dim = false,
		pick
	}: {
		state: FarEnd;
		scene?: SceneId;
		picture?: PictureState;
		closing?: boolean;
		lit?: boolean;
		dim?: boolean;
		pick?: () => void;
	} = $props();

	const WORDS: Record<FarEnd, string> = {
		off: 'Nothing yet: the stream has not started.',
		arriving: 'On its way. It shows at home a little after you start.',
		live: 'Arrived: people at home can see and hear it.',
		ending: 'Still showing: home is a little behind the room.',
		ended: 'Ended at home too.'
	};
</script>

<!-- A tap here is a shortcut for pointers; the region list is the keyboard path. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<section
	class="far"
	class:lit
	class:dim
	class:pick={!!pick}
	aria-label="At home, on Subsplash (practice)"
	onclick={pick}
>
	<div class="in">
		<p class="head"><Icon name="home" size={16} /> At home, on Subsplash</p>
		<div class="phone">
			{#if state === 'live' || state === 'ending'}
				<StreamScene {scene} {picture} {closing} />
			{:else}
				<div class="blank" class:wait={state === 'arriving'}>
					{#if state === 'arriving'}
						<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>
					{:else}
						<Icon name={state === 'ended' ? 'check' : 'clock'} size={22} />
					{/if}
				</div>
			{/if}
		</div>
		<div class="words">
			<p class="said" aria-live="polite">{WORDS[state]}</p>
			{#if state === 'arriving'}<p class="real">{FAR_END.realWords}</p>{/if}
		</div>
	</div>
</section>

<style>
	.far {
		/* The pretend picture keeps its own palette; the hub tokens do not apply to it. */
		--phone-bg: #0d1620;
		--blank-bg: #1b2430;
		--blank-ink: #c9d3de;
		container-type: inline-size;
		padding: var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
		outline: 2px solid transparent;
		min-width: 0;
		transition: filter var(--dur-2) var(--ease-out);
	}
	.in {
		display: grid;
		gap: var(--s-2);
		align-content: start;
	}
	.words {
		display: grid;
		gap: var(--s-1);
		align-content: start;
	}
	@container (min-width: 34rem) {
		.in {
			grid-template-columns: minmax(0, 18rem) minmax(0, 1fr);
			grid-template-areas: 'head head' 'phone words';
			column-gap: var(--s-4);
		}
		.head {
			grid-area: head;
		}
		.phone {
			grid-area: phone;
		}
		.words {
			grid-area: words;
		}
	}
	.pick {
		cursor: pointer;
	}
	.lit {
		outline-color: var(--game-gold);
		outline-offset: 2px;
	}
	/* Steps back by colour only, so its words keep their contrast (WCAG 1.4.3, ui:a11y). */
	.dim {
		filter: saturate(0.2);
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-1h);
		margin: 0;
		font-weight: var(--w-bold);
	}
	.phone {
		padding: var(--s-2);
		border-radius: var(--r-lg);
		background: var(--phone-bg);
		max-width: 22rem;
	}
	.blank {
		display: grid;
		place-items: center;
		aspect-ratio: 16 / 9;
		border-radius: var(--r-xs);
		background: var(--blank-bg);
		color: var(--blank-ink);
	}
	.dots {
		display: inline-flex;
		gap: var(--s-1h);
	}
	.dots i {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: currentColor;
		opacity: 0.6;
	}
	@media (prefers-reduced-motion: no-preference) {
		.dots i {
			animation: blink 1.2s ease-in-out infinite;
		}
		.dots i:nth-child(2) {
			animation-delay: 0.2s;
		}
		.dots i:nth-child(3) {
			animation-delay: 0.4s;
		}
	}
	@keyframes blink {
		50% {
			opacity: 1;
		}
	}
	.said,
	.real {
		margin: 0;
		font-size: var(--t-sm);
	}
	.real {
		color: var(--ink2);
	}
</style>
