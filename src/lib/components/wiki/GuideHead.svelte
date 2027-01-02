<script lang="ts">
	// The top of a guide: its section, its title and what it is for in a line. A guide about a job has
	// that job's drawing beside them where there is room (docs/DESIGN.md "Sketches"); on a phone the
	// words come first and alone.
	import { Sketch } from '#lib/components/ui/index.js';
	import { JOB_SKETCH } from '#lib/sketches.js';
	import type { SectionLook } from '#lib/wiki/sections.js';
	import GuideCover from './GuideCover.svelte';

	let {
		title,
		summary = '',
		look,
		section,
		href
	}: {
		title: string;
		summary?: string;
		look: SectionLook;
		/** The section's name, and where it goes. */
		section: string;
		href: string;
	} = $props();

	const art = $derived(JOB_SKETCH[look.tone as keyof typeof JOB_SKETCH]);
</script>

<div class="top" class:drawn={!!art}>
	<div class="words">
		<GuideCover {look} {section} {href} />
		<h1>{title}</h1>
		{#if summary}<p>{summary}</p>{/if}
	</div>
	{#if art}<div class="art"><Sketch name={art} size={112} /></div>{/if}
</div>

<style>
	.top {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-items: center;
		gap: var(--s-6);
		min-width: 0;
	}
	.words {
		min-width: 0;
	}
	h1 {
		margin: 0;
		font-weight: var(--w-bold);
		font-size: var(--t-2xl);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-head);
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	p {
		margin: var(--s-3) 0 0;
		font-size: var(--t-md);
		line-height: var(--lh-body);
		color: var(--ink2);
		max-width: 62ch;
	}
	/* Hidden on a phone, and lazy, so it is not fetched there either. */
	.art {
		display: none;
	}
	@container guide (min-width: 36rem) {
		.drawn {
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.art {
			display: block;
		}
	}
	@media print {
		.art {
			display: none;
		}
	}
</style>
