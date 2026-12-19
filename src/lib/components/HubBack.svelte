<script lang="ts">
	// Hub settings on a phone: a visible way back to the team you lead from, at the top of the page
	// (from 1024px the places are always in the top bar). Only on a page with a tab of its own: a
	// sub-page's header already has its back link to its parent. `hub-back.ts` decides the words.
	import { page } from '$app/state';
	import { BackLink } from '#lib/components/ui/index.js';
	import { hubBack } from '#lib/hub-back.js';
	import { preferFor } from '#lib/frame-space.svelte.js';

	const back = $derived(
		hubBack(
			page.data.myRoles,
			page.url.pathname,
			preferFor(page.data),
			(page.data as { navTeam?: string | null }).navTeam
		)
	);
</script>

{#if back}
	<div class="hub-back"><BackLink href={back.href} label={back.label} /></div>
{/if}

<style>
	.hub-back {
		display: flex;
		margin-bottom: var(--s-1);
	}
	@media (min-width: 1024px) {
		.hub-back {
			display: none;
		}
	}
</style>
