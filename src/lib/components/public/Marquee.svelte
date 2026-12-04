<script lang="ts">
	// A short phrase drifting slowly across a band: one moment of energy. Decorative: the
	// moving copies are aria-hidden and the words are read once, in the hidden paragraph. The
	// parent pauses it on hover and focus (`.track`, see JoinPrompt); reduced motion stops it
	// (the first copy just sits there).
	let { text }: { text: string } = $props();
	const runs = [0, 1, 2, 3];
</script>

<p class="visually-hidden">{text}</p>
<div class="marquee" aria-hidden="true">
	<div class="track">
		{#each [0, 1] as g (g)}
			<span class="group">
				{#each runs as r (r)}
					<span class="phrase">{text}</span><span class="sep"></span>
				{/each}
			</span>
		{/each}
	</div>
</div>

<style>
	.marquee {
		overflow: hidden;
		border-block: 1px solid var(--side-line);
		padding-block: var(--s-4);
	}
	.track {
		display: flex;
		width: max-content;
		animation: drift 70s linear infinite;
	}
	.group {
		display: flex;
		align-items: center;
		flex: none;
	}
	.phrase {
		flex: none;
		font-family: var(--sans);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-tight);
		font-size: var(--pub-display-2);
		line-height: var(--lh-tight);
		white-space: nowrap;
		color: var(--side-ink);
	}
	.sep {
		flex: none;
		width: 0.6rem;
		height: 0.6rem;
		margin-inline: clamp(var(--s-6), 4vw, var(--s-12));
		border-radius: var(--r-pill);
		background: var(--sky);
	}
	@keyframes drift {
		to {
			transform: translateX(-50%);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.track {
			animation: none;
		}
	}
</style>
