<script lang="ts">
	// The number on the installed app's icon, kept equal to the bell ("For you"). Draws nothing.
	// Rules in src/lib/app-badge.ts; docs/REFERENCE.md "Install and push".
	import { page } from '$app/state';
	import { applyBadge, badgeFor } from '#lib/app-badge.js';
	import { frameValue } from '#lib/frame-stream.svelte.js';

	// The rail streams (frame-stream.svelte.ts): until it is in, the icon keeps what it had.
	const want = $derived(
		badgeFor({
			...(page.data as Parameters<typeof badgeFor>[0]),
			rail: frameValue<{ forYou?: number }>(page.data, 'rail') ?? null
		})
	);
	$effect(() => {
		if (want === null || typeof navigator === 'undefined') return;
		void applyBadge(navigator as Navigator & Parameters<typeof applyBadge>[0], want);
	});
</script>
