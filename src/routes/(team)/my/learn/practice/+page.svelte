<script lang="ts">
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import PracticeGrid from '#lib/components/practice/PracticeGrid.svelte';
	import PracticeRounds from '#lib/components/practice/PracticeRounds.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { Card } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Seo title="Practice" noindex />

<div class="page-wrap page-col fill">
	<AcademyHeader
		current="/my/learn"
		title="Practice"
		lede="Short warm-ups for real booth skills, whenever you like. Nobody is asked to play, and only you see your scores."
	/>
	<PracticeGrid results={data.results} />
	<Card href="/my/learn/desk" title="Sound desk" job="sound" pad="line">
		<p>
			Look round the sound desk one control at a time, try the gain, EQ and fader, or check yourself
			with Find the control.
		</p>
	</Card>
	<Card href="/my/learn/slides" title="Slides" job="pp" pad="line">
		<p>
			A practice slides screen: look round it, then follow a service and change the words on cue.
		</p>
	</Card>
	<Card href="/my/learn/stream" title="Stream" job="stream" pad="line">
		<p>Practise going live, watching the stream and choosing shots, for both services.</p>
	</Card>
	<PracticeRounds results={data.results} />
</div>
