<script lang="ts">
	import PageIntro from '#lib/components/PageIntro.svelte';
	import ComingNext from '#lib/components/ComingNext.svelte';

	const joinForm =
		'https://docs.google.com/forms/d/e/1FAIpQLScMHiyVu-OyNbys5sxDsAswj_ACEikxiqMwUmmteliNpeOBrA/viewform';
</script>

<svelte:head><title>Get involved · Crestview Media Team</title></svelte:head>

<PageIntro title="Get involved" lede="From small to big. Every step is a fine place to stop." />
<ComingNext>
	<p>
		Watch a Sunday from the booth, try one job with someone beside you, join the rota, help with a
		one-off or give gear. Ready now? <a href={joinForm}>Fill in the Join the team form</a>.
	</p>
</ComingNext>
