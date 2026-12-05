<script lang="ts">
	// Practice (docs/REFERENCE.md "Practice", DESIGN.md "Practice drills" and "Trainers"): the
	// practice screens and the drills on one shelf per job, with your own rounds beside them.
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import PracticeHub from '#lib/components/practice/PracticeHub.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Seo title="Practice" noindex />

<div class="page-wrap page-col fill">
	<AcademyHeader
		title="Practice"
		lede="Short warm-ups, whenever you like. Only you see your scores."
		deep
	/>
	<PracticeHub results={data.results} />
</div>
