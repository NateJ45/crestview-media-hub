<script lang="ts">
	// "Is the booth ready?" (DESIGN.md "Booth lamps"): one lamp per booth link an admin has
	// switched on (OBS, ProPresenter, the X32), from the bridge on the booth PC. The lamps are the
	// systems strip's (a word and a line beside every bulb, amber only for dropped frames, never
	// red, "not yet" neutral). They come with the live state, so they refresh with it.
	import Icon from '../Icon.svelte';
	import SystemsStrip from '../admin/SystemsStrip.svelte';
	import { sem } from '#lib/semantics.js';
	import type { SystemLamp } from '#lib/console-systems.js';

	let { lamps }: { lamps: SystemLamp[] } = $props();
	const s = sem('booth');
	const ready = $derived(lamps.filter((l) => l.tone !== 'quiet').length);
	const uid = $props.id();
</script>

<section class="booth" aria-labelledby="{uid}-h" data-tour="booth-ready">
	<p class="bh" id="{uid}-h">
		<Icon name={s.icon} size={18} stroke={2.3} />
		<strong>{s.label}</strong>
		<span>{ready} of {lamps.length} ready</span>
	</p>
	<SystemsStrip {lamps} label="Booth lamps" tour="booth-lamps" />
</section>

<style>
	.booth {
		display: grid;
		gap: var(--s-2);
	}
	.bh {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.bh strong {
		color: var(--ink);
		font-size: var(--t-base);
	}
</style>
