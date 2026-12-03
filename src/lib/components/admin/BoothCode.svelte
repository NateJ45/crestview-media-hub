<script lang="ts">
	// The booth QR sheet (docs/SWITCH.md "I'm here"): the code, a line of words, and Print. The
	// code is the same drawing the gear stickers use (src/lib/qr.ts). Print at actual size.
	import { Button } from '#lib/components/ui/index.js';

	let { size, path, address }: { size: number; path: string; address: string } = $props();
</script>

<div class="sheet">
	<svg
		viewBox="0 0 {size} {size}"
		shape-rendering="crispEdges"
		role="img"
		aria-label="QR code for the booth check-in page"
		data-url={address}
	>
		<rect width={size} height={size} fill="#ffffff" />
		<path d={path} fill="#000000" />
	</svg>
	<p class="words">
		<strong>I'm here</strong>
		<span>Scan when you get to the booth, then tap the button.</span>
	</p>
</div>
<div class="screen-only act">
	<Button type="button" icon="print" onclick={() => window.print()}>Print the code</Button>
</div>

<style>
	.sheet {
		display: grid;
		justify-items: center;
		gap: var(--s-4);
		max-width: 28rem;
		margin-inline: auto;
		padding: var(--s-5);
		background: var(--white);
		color: var(--black);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg, 12px);
	}
	svg {
		width: min(100%, 20rem);
		height: auto;
	}
	.words {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		text-align: center;
	}
	.words strong {
		font-size: var(--t-xl, 1.5rem);
	}
	.act {
		display: flex;
		justify-content: center;
		margin-block-start: var(--s-4);
	}
	@media print {
		.sheet {
			border: 0;
			max-width: none;
			padding: 0.5in;
		}
		svg {
			width: 6in;
		}
		.words {
			color: #000;
		}
	}
</style>
