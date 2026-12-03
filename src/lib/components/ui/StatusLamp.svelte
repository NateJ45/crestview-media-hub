<script lang="ts">
	// A status lamp, the booth's tally language (DESIGN.md "Status lamps"): red Live, green
	// Next, grey Off air. Square corners and a solid fill, with a shape (dot, arrow, ring)
	// and a word, so it never reads as a job pill and never depends on colour alone.
	// Only service-status.ts decides the state; never set "live" from anything else.
	import type { LampState } from '#lib/service-status.js';
	import { changed } from '#lib/motion.js';

	let { state, label }: { state: LampState; label?: string } = $props();
	const words: Record<LampState, string> = { live: 'Live', next: 'Next', off: 'Off air' };
</script>

<span class="lamp {state}" use:changed>
	<span class="mark" aria-hidden="true"></span>{label ?? words[state]}
</span>

<style>
	.lamp {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 30px;
		padding: var(--s-h) var(--s-3);
		border-radius: var(--r-xs);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
		white-space: nowrap;
		transition:
			background-color var(--dur-swap) var(--press),
			color var(--dur-swap) var(--press);
	}
	.mark {
		flex: none;
	}
	.live {
		background: var(--live);
		color: var(--liveink);
	}
	.live .mark {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: currentColor;
	}
	.next {
		background: var(--next);
		color: var(--nextink);
	}
	.next .mark {
		width: 0;
		height: 0;
		border-left: 10px solid currentColor;
		border-top: 6px solid transparent;
		border-bottom: 6px solid transparent;
	}
	.off {
		background: var(--sf2);
		color: var(--ink2);
		box-shadow: var(--ring-firm);
	}
	.off .mark {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		box-shadow: inset 0 0 0 2px currentColor; /* raw-ok: ring in the current text colour */
	}
	@media (prefers-reduced-motion: no-preference) {
		.live .mark {
			animation: lamp 1.8s ease-in-out infinite;
		}
	}
	@keyframes lamp {
		50% {
			opacity: 0.35;
		}
	}
</style>
