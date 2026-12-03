<script lang="ts">
	// Every course as a card on the board, in course order.
	import CourseCard from './CourseCard.svelte';
	import type { CourseProgress } from '#lib/courses.js';

	let {
		courses
	}: {
		courses: {
			slug: string;
			title: string;
			summary: string;
			level: string;
			lessons: number;
			minutes: number;
			tone: 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video' | null;
			jobLabel: string | null;
			progress: CourseProgress;
		}[];
	} = $props();
</script>

<ul class="board shelf" role="list" data-vt-cards>
	{#each courses as c (c.slug)}
		<CourseCard
			href="/my/learn/c/{c.slug}"
			title={c.title}
			summary={c.summary}
			level={c.level}
			lessons={c.lessons}
			minutes={c.minutes}
			tone={c.tone}
			jobLabel={c.jobLabel}
			progress={c.progress}
		/>
	{/each}
</ul>

<style>
	.shelf {
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
