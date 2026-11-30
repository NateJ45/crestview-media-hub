<script lang="ts">
	// Churchfront for volunteers: what it is, why it helps, how to join Crestview's account and
	// how to use it alongside our own courses. Our words; links go to Churchfront itself.
	import Seo from '#lib/components/Seo.svelte';
	import ChurchfrontGuide from '#lib/components/courses/ChurchfrontGuide.svelte';
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
</script>

<Seo title="Churchfront" noindex />

<div class="page-wrap page-col">
	<AcademyHeader
		current="/wiki"
		title="Churchfront"
		lede="Churchfront is a video training library for church sound, camera and streaming teams. Crestview has an account, and you are invited."
	/>

	<ChurchfrontGuide />
</div>
