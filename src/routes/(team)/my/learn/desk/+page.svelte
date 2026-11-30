<script lang="ts">
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import DeskExplore from '#lib/components/desk/DeskExplore.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { deskTrainerChecked } from '#lib/content/desk-controls.js';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Seo title="Sound desk" noindex />

<div class="page-wrap page-col">
	<AcademyHeader
		current="/my/learn/paths"
		title="Sound desk"
		lede="Look round the sound desk one control at a time: what it does, when you touch it on a Sunday, and when to leave it alone."
		status={deskTrainerChecked ? undefined : 'Being checked against the booth'}
	/>
	<DeskExplore set={data.set} start={page.url.searchParams.get('c')} />
</div>
