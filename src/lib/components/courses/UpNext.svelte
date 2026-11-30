<script lang="ts">
	// "Up next" under a lesson: the next few lessons of the course, then the quiz, so you can
	// see how much is left and jump on. Plain links; the lead button above them still does the
	// main thing (mark done, go on).
	import { Card, ListRow } from '#lib/components/ui/index.js';

	let {
		base,
		lessons,
		quiz
	}: {
		base: string;
		lessons: { id: string; n: number; title: string; minutes: number }[];
		/** The quiz is the next thing after these lessons. */
		quiz: boolean;
	} = $props();
</script>

{#if lessons.length || quiz}
	<Card title="Up next" pad="flush">
		<ul class="ui-list">
			{#each lessons as x (x.id)}
				<ListRow
					title="Lesson {x.n}: {x.title}"
					meta="About {x.minutes} min"
					href="{base}/{x.id}"
				/>
			{/each}
			{#if quiz}
				<ListRow title="The quiz" meta="Check what you took in" href="{base}/quiz" />
			{/if}
		</ul>
	</Card>
{/if}
