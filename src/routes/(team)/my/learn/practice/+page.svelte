<script lang="ts">
	// Practice (docs/REFERENCE.md "Practice", DESIGN.md "Practice drills" and "Trainers"): a shelf a
	// job with its practice screens and quick rounds, the job you are on next first.
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import PracticeHub from '#lib/components/practice/PracticeHub.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Seo title="Practice" noindex />

<div class="page-wrap page-col fill">
	<AcademyHeader title="Practice" deep />
	<PracticeHub results={data.results} panels={data.panels} next={data.railSunday} />
</div>
