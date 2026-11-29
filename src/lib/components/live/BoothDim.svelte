<script lang="ts">
	// "Booth dim": darker surfaces and softer ink for a dark booth, on the pages used during a
	// service only, and only while one of them is open. Never a red theme; every text pair still
	// passes AA (booth-dim.spec.ts). The tokens are `:root[data-booth='dim']` in app.css, on top
	// of the dark theme. docs/DESIGN.md "Live Sunday".
	import Chip from '../ui/Chip.svelte';
	import type { LiveRunClient } from '#lib/live-run-client.svelte.js';

	let { lr }: { lr: LiveRunClient } = $props();

	$effect(() => {
		if (!lr.dim) return;
		const root = document.documentElement;
		const theme = root.getAttribute('data-theme');
		root.setAttribute('data-theme', 'dark');
		root.setAttribute('data-booth', 'dim');
		return () => {
			root.removeAttribute('data-booth');
			if (theme) root.setAttribute('data-theme', theme);
			else root.removeAttribute('data-theme');
		};
	});
</script>

<Chip label="Booth dim" icon="bulb" selected={lr.dim} onclick={() => lr.setPref('dim', !lr.dim)} />
