<script lang="ts">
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
		current="/my/learn"
		lede="Short warm-ups for real booth skills, whenever you like. Nobody is asked to play, and only you see your scores."
	/>
	<h2 class="band">Practice</h2>
	<PracticeGrid results={data.results} />
	<PracticeRounds results={data.results} />
</div>
