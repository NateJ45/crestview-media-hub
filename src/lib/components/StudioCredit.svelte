<script lang="ts">
	// The maker's credit: one quiet line, "Designed by Nixon Creative Studio", the name a link to
	// the studio's site. One component so the words and the address are never typed twice. It sits
	// where a page ends (the public footer, the strip under the signed-in page, the phone's person menu, Settings),
	// never in a header, a card or a live screen. DESIGN.md "Studio credit".
	import { STUDIO_NAME, STUDIO_URL } from '#lib/studio-credit.js';

	let {
		tone = 'hub',
		align = 'start',
		space = false
	}: {
		/** `pub`: public pages. `frame`: the navy frame under the page. `hub`: a signed-in page or sheet. */
		tone?: 'pub' | 'frame' | 'hub';
		align?: 'start' | 'center';
		/** Room above it, for the end of a page that has none of its own. */
		space?: boolean;
	} = $props();
</script>

<p class="credit" data-tone={tone} data-align={align} class:space>
	Designed by
	<a href={STUDIO_URL} target="_blank" rel="noopener">{STUDIO_NAME}</a>
</p>

<style>
	.credit {
		--c-quiet: var(--ink3);
		--c-name: var(--ink2);
		--c-over: var(--ink);
		margin: 0;
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
		color: var(--c-quiet);
	}
	.credit[data-tone='pub'] {
		--c-quiet: var(--pub-quiet);
		--c-name: var(--pub-ink);
		--c-over: var(--pub-ink);
	}
	.credit[data-tone='frame'] {
		--c-quiet: var(--brand-band-ink2);
		--c-name: var(--brand-band-ink2);
		--c-over: var(--brand-band-ink);
		font-size: var(--t-xs);
	}
	.credit[data-align='center'] {
		text-align: center;
	}
	.credit.space {
		padding-top: var(--s-6);
	}
	/* The name: a hairline that draws in from the left on hover and keyboard focus. The padding
	   keeps the pointer target at 24px or more without moving the line of text. */
	a {
		display: inline-block;
		padding-block: var(--s-1);
		margin-block: calc(var(--s-1) * -1);
		color: var(--c-name);
		font-weight: var(--w-medium);
		text-decoration: none;
		background: linear-gradient(currentColor, currentColor) no-repeat left calc(100% - var(--s-1)) /
			0 var(--ring-w-1);
		transition:
			color var(--dur-2) var(--press),
			background-size var(--dur-2) var(--press);
	}
	a:hover,
	a:focus-visible {
		color: var(--c-over);
		background-size: 100% var(--ring-w-1);
	}
	/* Public pages are phone first: the name is a full 44px target there, the hairline still
	   under the words. */
	.credit[data-tone='pub'] a {
		--pad: calc((var(--tap) - 1lh) / 2);
		padding-block: var(--pad);
		margin-block: 0;
		background-position: left calc(100% - var(--pad));
	}
	.credit[data-tone='frame'] a:focus-visible {
		outline-color: var(--brand-band-ink);
	}
	@media (prefers-reduced-motion: reduce) {
		a {
			transition: none;
		}
	}
</style>
