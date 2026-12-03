<script lang="ts">
	// The one switch from a hub screen's name to its drawn component, shared by the hub glimpse's
	// stage and cards styles, so a new screen in HUB_SCREENS is drawn everywhere at once.
	import type { HubScreen } from '#lib/blocks/types.js';
	import PreviewBadges from './PreviewBadges.svelte';
	import PreviewLesson from './PreviewLesson.svelte';
	import PreviewPath from './PreviewPath.svelte';
	import PreviewThisSunday from './PreviewThisSunday.svelte';
	import PreviewTools from './PreviewTools.svelte';

	let { kind }: { kind: HubScreen } = $props();
</script>

{#if kind === 'path'}<PreviewPath />
{:else if kind === 'lesson'}<PreviewLesson />
{:else if kind === 'badges'}<PreviewBadges />
{:else if kind === 'thisSunday'}<PreviewThisSunday />
{:else}<PreviewTools {kind} />{/if}
