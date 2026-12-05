<script lang="ts">
	// Practice (docs/REFERENCE.md "Practice", DESIGN.md "Practice drills" and "Trainers"): the drill cards,
	// then your rounds, the practice screens and how practice works.
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import PracticeGrid from '#lib/components/practice/PracticeGrid.svelte';
	import PracticeRounds from '#lib/components/practice/PracticeRounds.svelte';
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
	<PracticeGrid results={data.results} />
	<PracticeRounds results={data.results} />
</div>
