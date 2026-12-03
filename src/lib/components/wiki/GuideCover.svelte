<script lang="ts">
	// The guide's cover band: a console label bar (CueTile) in the section's saturated colour with
	// its icon and its name, in the ink that is 4.5:1 or better on it, in both themes. From 1024px
	// only: on a phone the band pushed the answer down, and the guide bar's back link already
	// carries the section's icon and name (wave 2.8).
	import Icon from '../Icon.svelte';
	import type { SectionLook } from '#lib/wiki/sections.js';

	let { look, section }: { look: SectionLook; section: string } = $props();
</script>

<div class="cover tone-{look.tone}">
	<Icon name={look.icon} size={26} />
	<span class="cover-w">{section}</span>
</div>

<style>
	.cover {
		--tone: var(--ink2);
		display: none;
		align-items: center;
		gap: var(--s-3);
		min-height: 52px;
		margin: var(--s-2) 0 var(--s-5);
		padding: 0 var(--s-4);
		border-radius: var(--r-sm);
		background: var(--tone);
		color: var(--kink);
		font-weight: var(--w-bold);
	}
	.cover :global(svg) {
		flex-shrink: 0;
	}
	.cover-w {
		min-width: 0;
		overflow-wrap: anywhere;
		line-height: var(--lh-head);
	}
	.tone-sound {
		--tone: var(--sound);
	}
	.tone-pp {
		--tone: var(--pp);
	}
	.tone-stream {
		--tone: var(--stream);
	}
	.tone-cam {
		--tone: var(--cam);
	}
	.tone-photo {
		--tone: var(--photo);
	}
	.tone-video {
		--tone: var(--video);
	}
	.tone-warn {
		--tone: var(--warn);
	}
	.tone-info {
		--tone: var(--acc);
	}
	.tone-neutral {
		--tone: var(--ink2);
	}
	@media (min-width: 1024px) {
		.cover {
			display: flex;
			min-height: 60px;
		}
	}
	@media print {
		.cover {
			display: none;
		}
	}
</style>
