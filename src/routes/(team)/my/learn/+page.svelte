<script lang="ts">
	// Courses home: pick up where you left off, the Churchfront library, then every course.
	import Seo from '#lib/components/Seo.svelte';
	import CourseShelf from '#lib/components/courses/CourseShelf.svelte';
	import { Button, EmptyState, PageHeader, SectionHeader, Tabs } from '#lib/components/ui/index.js';
	import { LEARN_TABS } from '#lib/team.js';
	import LearnLead from '#lib/components/courses/LearnLead.svelte';
	import LearningRhythm from '#lib/components/courses/LearningRhythm.svelte';
	import Milestones from '#lib/components/courses/Milestones.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Seo title="Courses" noindex />

<div class="page-wrap page-col">
	<PageHeader
		title="Learning"
		lede="Short courses about our own booth and Sundays, each with a quiz at the end. Your place is saved, so do a lesson whenever you have ten minutes."
	>
		{#snippet tabs()}
			<Tabs items={[...LEARN_TABS]} current="/my/learn" label="Learning" />
		{/snippet}
	</PageHeader>

	<LearnLead resume={data.resume} />

	<div class="grid-2">
		<LearningRhythm
			weeks={data.rhythm.weeks}
			words={data.rhythm.words}
			teamMonth={data.teamMonth}
		/>
		<Milestones items={data.milestones} show={2} />
	</div>

	<section class="stack" aria-labelledby="courses-h">
		<SectionHeader
			id="courses-h"
			title="Courses"
			count={data.courses.length}
			lede={data.passed
				? `You have passed ${data.passed} of ${data.courses.length}.`
				: 'Start with Media Team 101, then the course for your job.'}
		/>
		{#if data.courses.length}
			<CourseShelf courses={data.courses} />
		{:else}
			<EmptyState title="No courses yet" icon="book">
				The coordinators are writing them. Your job path has guides and videos in the meantime.
				{#snippet action()}
					<Button href="/my/learn/paths" variant="secondary">See your job path</Button>
				{/snippet}
			</EmptyState>
		{/if}
	</section>
</div>
