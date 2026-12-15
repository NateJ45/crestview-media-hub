<script lang="ts">
	// A section's icon, on a tinted tile only for a job's section (drawn from our tokens, never an
	// emoji). Decorative: the section's name always sits beside it.
	import Icon from '../Icon.svelte';
	import type { SectionLook, SectionTone } from '#lib/wiki/sections.js';

	let { look, size = 'md' }: { look: SectionLook; size?: 'sm' | 'md' | 'lg' } = $props();

	const COLOURS: Record<SectionTone, [string, string]> = {
		sound: ['var(--sound)', 'var(--soundbg)'],
		pp: ['var(--pp)', 'var(--ppbg)'],
		stream: ['var(--stream)', 'var(--streambg)'],
		cam: ['var(--cam)', 'var(--cambg)'],
		photo: ['var(--photo)', 'var(--photobg)'],
		video: ['var(--video)', 'var(--videobg)'],
		warn: ['var(--warn)', 'var(--warnbg)'],
		info: ['var(--acc)', 'var(--accbg)'],
		neutral: ['var(--ink2)', 'var(--sf2)']
	};
	// Only a job's own section keeps its tinted tile; the rest are a plain icon (the calmer hub).
	const QUIET = new Set<SectionTone>(['info', 'neutral', 'warn']);
	const px = $derived(size === 'sm' ? 18 : size === 'md' ? 22 : 30);
</script>

<span
	class="si {size}"
	aria-hidden="true"
	style:color={QUIET.has(look.tone) ? 'var(--ink2)' : COLOURS[look.tone][0]}
	style:background={QUIET.has(look.tone) ? 'transparent' : COLOURS[look.tone][1]}
>
	<Icon name={look.icon} size={px} />
</span>

<style>
	.si {
		flex-shrink: 0;
		display: inline-grid;
		place-items: center;
		border-radius: var(--r-sm);
	}
	.sm {
		width: 28px;
		height: 28px;
		border-radius: var(--r-xs);
	}
	.md {
		width: 44px;
		height: 44px;
	}
	.lg {
		width: 64px;
		height: 64px;
		border-radius: var(--r-sm);
		box-shadow: 0 0 0 var(--ring-w-4) var(--bg);
	}
</style>
