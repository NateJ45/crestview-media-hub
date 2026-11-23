<script lang="ts">
	// Courses home: pick up where you left off, the Churchfront library, then every course.
	import Seo from '#lib/components/Seo.svelte';
	import CourseShelf from '#lib/components/courses/CourseShelf.svelte';
	import { Button, EmptyState, PageHeader, SectionHeader, Tabs } from '#lib/components/ui/index.js';
	import { groupByTeam } from '#lib/courses.js';
	import LearnLead from '#lib/components/courses/LearnLead.svelte';
	import LearningRhythm from '#lib/components/courses/LearningRhythm.svelte';
	import Milestones from '#lib/components/courses/Milestones.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const groups = $derived(groupByTeam(data.courses));
</script>

<Seo title="Courses" noindex />

<div class="page-wrap page-col">
	<PageHeader
		title="Learning"
		lede="Short courses about our own booth and Sundays, each with a quiz at the end. Your place is saved, so do a lesson whenever you have ten minutes."
	>
		{#snippet tabs()}
			<Tabs items={[...data.tabs]} current="/my/learn" label="Learning" />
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
				: data.tabs.length > 2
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
				The coordinators are writing them. Your job path has guides and videos in the meantime.
				{#snippet action()}
					{#if data.tabs.length > 2}
						<Button href="/my/learn/paths" variant="secondary">See your job path</Button>
					{:else}
						<Button href="/wiki" variant="secondary">Read the guides</Button>
					{/if}
				{/snippet}
			</EmptyState>
		{/if}
	</section>
</div>
