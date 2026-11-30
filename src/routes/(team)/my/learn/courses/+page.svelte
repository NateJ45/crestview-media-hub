<script lang="ts">
	// Courses and quizzes (an Academy view): pick up where you left off, then every course.
	import Seo from '#lib/components/Seo.svelte';
	import CourseShelf from '#lib/components/courses/CourseShelf.svelte';
	import { Button, EmptyState, SectionHeader } from '#lib/components/ui/index.js';
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import { groupByTeam } from '#lib/courses.js';
	import ResumeCard from '#lib/components/courses/ResumeCard.svelte';
	import LearningRhythm from '#lib/components/courses/LearningRhythm.svelte';
	import Milestones from '#lib/components/courses/Milestones.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const groups = $derived(groupByTeam(data.courses));
</script>

<Seo title="Courses" noindex />

<div class="page-wrap page-col">
	<AcademyHeader
		current="/my/learn/courses"
		lede="Short courses about our own booth and Sundays, each with a quiz at the end. Your place is saved, so do a lesson whenever you have ten minutes."
	/>

	{#if data.resume}<ResumeCard resume={data.resume} />{/if}

	<section class="stack" aria-labelledby="courses-h">
		<SectionHeader
			id="courses-h"
			title="Courses"
			count={data.courses.length}
			lede={data.passed
				? `You have passed ${data.passed} of ${data.courses.length}.`
				: can(page.data.myRoles, 'team.enter')
					? 'Start with Media Team 101, then the course for your job.'
					: 'Take them in order, or pick the one you need.'}
		/>
		{#if data.courses.length}
			{#if groups.length > 1}
				{#each groups as g (g.id)}
					<div class="stack" role="group" aria-labelledby="team-{g.id}">
						<SectionHeader id="team-{g.id}" level={3} title={g.label} count={g.courses.length} />
						<CourseShelf courses={g.courses} />
					</div>
				{/each}
			{:else}
				<CourseShelf courses={data.courses} />
			{/if}
		{:else}
			<EmptyState title="No courses yet" icon="book">
				Courses are being written; your job path has guides and videos in the meantime.
				{#snippet action()}
					{#if can(page.data.myRoles, 'team.enter')}
						<Button href="/my/learn/paths" variant="secondary">See your job path</Button>
					{:else}
						<Button href="/wiki" variant="secondary">Read the guides</Button>
					{/if}
				{/snippet}
			</EmptyState>
		{/if}
	</section>

	<!-- The courses are what you came for; the rhythm and milestones come after them. -->
	{#if data.courses.length}
		<div class="grid-2">
			<LearningRhythm
				weeks={data.rhythm.weeks}
				words={data.rhythm.words}
				teamMonth={data.teamMonth}
			/>
			<Milestones items={data.milestones} show={2} />
		</div>
	{/if}

	<p class="more-link">
		Want more video? <a href="/my/learn/churchfront">Churchfront has a free training library</a>.
	</p>
</div>
