<script lang="ts">
	// A small label pill: status, job, service. Always has words; the dot is extra. Colour is for
	// status and job: the neutral tone is plain grey words with no pill (a count is never a pill, and
	// an alert is a `dot`), DESIGN.md "Badges and counts".
	import type { Snippet } from 'svelte';
	import { changed } from '#lib/motion.js';

	type Tone =
		| 'neutral'
		| 'info'
		| 'ok'
		| 'warn'
		| 'bad'
		| 'sound'
		| 'pp'
		| 'stream'
		| 'cam'
		| 'photo'
		| 'video'
		| 'svcC'
		| 'svcT'
		| 'worship';

	let {
		tone = 'neutral',
		dot = false,
		children
	}: { tone?: Tone; dot?: boolean; children: Snippet } = $props();

	const map: Record<Tone, [string, string]> = {
		neutral: ['var(--ink2)', 'var(--sf2)'],
		info: ['var(--acc)', 'var(--accbg)'],
		ok: ['var(--ok)', 'var(--okbg)'],
		warn: ['var(--warn)', 'var(--warnbg)'],
		bad: ['var(--badink)', 'var(--badbg)'],
		sound: ['var(--sound)', 'var(--soundbg)'],
		pp: ['var(--pp)', 'var(--ppbg)'],
		stream: ['var(--stream)', 'var(--streambg)'],
		cam: ['var(--cam)', 'var(--cambg)'],
		photo: ['var(--photo)', 'var(--photobg)'],
		video: ['var(--video)', 'var(--videobg)'],
		svcC: ['var(--svcC)', 'var(--svcCbg)'],
		svcT: ['var(--svcT)', 'var(--svcTbg)'],
		worship: ['var(--worship)', 'var(--worshipbg)']
	};
</script>

<span
	class="badge"
	class:plain={tone === 'neutral'}
	use:changed
	style:color={map[tone][0]}
	style:background={tone === 'neutral' ? 'transparent' : map[tone][1]}
>
	{#if dot}<span class="dot" aria-hidden="true"></span>{/if}{@render children()}
</span>

<style>
	.badge {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		min-height: 1.5rem;
		padding: 1px var(--s-2h);
		border-radius: var(--r-pill);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		/* A chip never runs past its card: a long one wraps inside its pill instead.
		   Table cells keep chips on one line so a column never squeezes them. */
		max-width: 100%;
		text-wrap: balance;
		overflow-wrap: anywhere;
		transition:
			background-color var(--dur-swap) var(--press),
			color var(--dur-swap) var(--press);
	}
	.plain {
		padding-inline: 0;
		font-weight: var(--w-regular);
	}
	:global(td) .badge,
	:global(th) .badge {
		white-space: nowrap;
	}
	.dot {
		width: 8px;
		height: 8px;
		border-radius: var(--r-pill);
		background: currentColor;
	}
</style>
