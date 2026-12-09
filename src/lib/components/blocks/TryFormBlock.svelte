<script lang="ts">
	// The "Try a Sunday" form (TryForm) with words beside it: on the home page, as the /try page
	// itself (which also shows the form's last answer and the job from the link), or as the dark
	// closing band (the home page's last section in the public redesign). `?team=av|creative|worship`
	// opens that team first (a link from a team page); it is read here in the page, never in the
	// load (src/lib/view-param.ts), and the block's own team is the fallback.
	import { page } from '$app/state';
	import type { LiveData, TryFormBlock } from '#lib/blocks/types.js';
	import { FORM_TEAMS } from '#lib/content/teams.js';
	import { viewParam } from '#lib/view-param.js';
	import TryFormClosing from './parts/TryFormClosing.svelte';
	import TryFormHome from './parts/TryFormHome.svelte';
	import TryFormPage from './parts/TryFormPage.svelte';

	let {
		block,
		form,
		job,
		shadowSunday = null
	}: {
		block: TryFormBlock;
		form?: LiveData['form'];
		job?: LiveData['job'];
		shadowSunday?: LiveData['shadowSunday'];
	} = $props();

	const shown = $derived({
		...block,
		team: viewParam(page.url, 'team', FORM_TEAMS, block.team ?? 'all')
	});
</script>

{#if block.variant === 'page'}
	<TryFormPage block={shown} {form} {job} {shadowSunday} />
{:else if block.variant === 'closing'}
	<TryFormClosing block={shown} {form} {job} {shadowSunday} />
{:else}
	<TryFormHome block={shown} />
{/if}
