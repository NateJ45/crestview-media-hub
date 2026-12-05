<script lang="ts">
	// The guide's section line (2026-12-05 polish; was a full-width saturated band): a small
	// tile in the section's colour with its icon, then the section's name as a link, above the
	// title, the way document apps name the shelf a page sits on. From 1024px only: on a phone
	// the guide bar's back link already carries the section's icon and name (wave 2.8).
	import Icon from '../Icon.svelte';
	import type { SectionLook } from '#lib/wiki/sections.js';

	let {
		look,
		section,
		href = '/wiki'
	}: { look: SectionLook; section: string; href?: string } = $props();
</script>

<a class="cover tone-{look.tone}" {href}>
	<span class="tile"><Icon name={look.icon} size={16} /></span>
	<span class="cover-w">{section}</span>
</a>

<style>
	.cover {
		--tone: var(--ink2);
		--tonebg: var(--sf2);
		display: none;
		align-items: center;
		gap: var(--s-2);
		align-self: flex-start;
		min-height: var(--tap);
		margin: var(--s-2) 0 var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-decoration: none;
	}
	@media (hover: hover) {
		.cover:hover .cover-w {
			color: var(--acc);
			text-decoration: underline;
			text-underline-offset: 3px;
		}
	}
	.cover:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
		border-radius: var(--r-xs);
	}
	.tile {
		display: inline-grid;
		place-items: center;
		width: var(--s-6);
		height: var(--s-6);
		border-radius: var(--r-xs);
		background: var(--tonebg);
		color: var(--tone);
	}
	.cover-w {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.tone-sound {
		--tone: var(--sound);
		--tonebg: var(--soundbg);
	}
	.tone-pp {
		--tone: var(--pp);
		--tonebg: var(--ppbg);
	}
	.tone-stream {
		--tone: var(--stream);
		--tonebg: var(--streambg);
	}
	.tone-cam {
		--tone: var(--cam);
		--tonebg: var(--cambg);
	}
	.tone-photo {
		--tone: var(--photo);
		--tonebg: var(--photobg);
	}
	.tone-video {
		--tone: var(--video);
		--tonebg: var(--videobg);
	}
	.tone-warn {
		--tone: var(--warn);
		--tonebg: var(--warnbg);
	}
	.tone-info {
		--tone: var(--acc);
		--tonebg: var(--skybg);
	}
	@media (min-width: 1024px) {
		.cover {
			display: inline-flex;
		}
	}
	@media print {
		.cover {
			display: none;
		}
	}
</style>
