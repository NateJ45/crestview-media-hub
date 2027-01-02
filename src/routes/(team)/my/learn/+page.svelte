<script lang="ts">
	// The Academy home (docs/ACADEMY-PLAN.md phase 2, DESIGN.md "Academy"): ONE lead, your next
	// step with one button, then your jobs as tiles (each one's path, practice, guides and
	// course), then quiet links into the library. No numbers beyond the step's own bar: level,
	// badges, rhythm and milestones live on Progress.
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import Earned from '#lib/components/game/Earned.svelte';
	import AcademyBento from '#lib/components/academy/AcademyBento.svelte';
	import JobProgress from '#lib/components/academy/JobProgress.svelte';
	import ChurchfrontCard from '#lib/components/team/ChurchfrontCard.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { Button, Card, ListRow } from '#lib/components/ui/index.js';
	import { page } from '$app/state';
	import AssignedList from '#lib/components/learning/AssignedList.svelte';
	import LearnSunday from '#lib/components/learning/LearnSunday.svelte';
	import { openSearch } from '#lib/components/wiki/search-state.svelte.js';
	import { can } from '#lib/capabilities.js';
	import { JOB_SKETCH } from '#lib/sketches.js';
	import { mayOpenTrainers } from '#lib/trainers.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Sent here from Get set up: one quiet way back above the header.
	const fromSetUp = $derived(page.url.searchParams.get('from') === 'get-set-up');
	const onTeam = $derived(can(data.myRoles, 'team.enter'));
	const practice = $derived(mayOpenTrainers(data.myRoles));
	// Your jobs lead; the others fold away so six tiles never bury the page.
	const mineJobs = $derived(data.jobs.filter((j) => j.mine));
	const otherJobs = $derived(mineJobs.length ? data.jobs.filter((j) => !j.mine) : []);
	const shownJobs = $derived(mineJobs.length ? mineJobs : data.jobs);
	// How much of what a leader gave you is still open, as the card's figure.
	const assignedOpen = $derived(data.assigned.filter((a) => a.state !== 'done').length);
	const assignedLeft = $derived(assignedOpen ? `${assignedOpen} to do` : 'All done');
	const stepHref = $derived(data.step ? `/my/learn/paths?job=${data.step.job}` : '');

	// The one thing to do next: the guide or course on the go, else your next path step, else a
	// course you have not begun. The title is the NEXT THING (the lesson or step) and the caption
	// names its course or job. A bar shows only once something is done, always with its words.
	const lead = $derived(
		data.guide
			? {
					heading: 'Hop back in',
					art: 'book' as const,
					facts: ['Guide'],
					kicker: 'Guide',
					title: data.guide.title,
					note: 'Pick up where you left off',
					bar: {
						value: data.guide.percent,
						max: 100,
						label: 'Read so far',
						count: `${data.guide.percent}% read`
					},
					href: `/wiki/${data.guide.slug}`,
					action: 'Pick up'
				}
			: data.resume
				? {
						heading: 'Hop back in',
						art: !data.resume.nextTitle
							? ('certificate' as const)
							: data.resume.tone
								? JOB_SKETCH[data.resume.tone]
								: ('book' as const),
						facts: data.resume.nextTitle
							? [
									`Lesson ${data.resume.done + 1} of ${data.resume.total}`,
									...(data.resume.nextMinutes ? [`${data.resume.nextMinutes} min`] : [])
								]
							: [],
						kicker: data.resume.title,
						title: data.resume.nextTitle ?? 'The final exam',
						note: data.resume.nextSummary,
						outline: data.resume.outline,
						bar: data.resume.done
							? {
									value: data.resume.done,
									max: data.resume.total,
									label: 'Lessons done',
									count: `${data.resume.done} of ${data.resume.total}`
								}
							: null,
						href: data.resume.href,
						action: data.resume.nextTitle ? 'Carry on' : 'Take the exam'
					}
				: data.step
					? {
							heading: 'Your next step',
							art: JOB_SKETCH[data.step.tone],
							facts: [`Step ${data.step.done + 1} of ${data.step.total}`],
							kicker: `${data.step.label} path`,
							title: data.step.title,
							note: `${data.step.kind}. ${data.step.who}`,
							bar: data.step.done
								? {
										value: data.step.done,
										max: data.step.total,
										label: `${data.step.label} path`,
										count: `${data.step.done} of ${data.step.total} steps done`
									}
								: null,
							href: stepHref,
							action: 'Start'
						}
					: data.start
						? {
								heading: 'Your next step',
								art: 'map' as const,
								facts: ['Course'],
								kicker: 'First course',
								title: data.start.title,
								note: data.start.summary,
								bar: null,
								href: `/my/learn/c/${data.start.slug}`,
								action: 'Start the course'
							}
						: null
	);
</script>

{#snippet library()}
	<Card
		tour="academy-library"
		title="Library"
		pad="flush"
		link={{ href: '/my/learn/library', label: 'Browse' }}
	>
		<ul class="ui-list">
			{#if data.hasCourses !== false}
				<ListRow
					title="Courses"
					meta="Short lessons with a final exam"
					href="/my/learn/library?kind=course"
					sem="courses"
				/>
			{/if}
			<ListRow title="Guides" meta="Step-by-step help for Sundays" href="/wiki" sem="guides" />
			{#if onTeam}
				<ListRow
					title="Practice"
					meta="Drills and the practice screens"
					href="/my/learn/practice"
					sem="practice"
				/>
			{/if}
			<ListRow
				title="Churchfront"
				meta="A free video training library"
				href="/my/learn/library?kind=churchfront"
				sem="find-video"
			/>
		</ul>
	</Card>
{/snippet}

<Seo title="Academy" noindex />

<div class="page-wrap page-col">
	{#if fromSetUp}
		<div><Button href="/my" variant="quiet">Back to Get set up</Button></div>
	{/if}
	<AcademyHeader current="/my/learn">
		{#snippet actions()}
			<span class="from-640">
				<Button variant="secondary" icon="search" onclick={() => openSearch()}>
					Search the Academy
				</Button>
			</span>
		{/snippet}
	</AcademyHeader>

	<div class="dash">
		<div class="s-8 m-12 dash-col">
			<AcademyBento {lead} wash={data.resume || data.guide ? undefined : data.step?.tone} />
			<Earned earned={data.earned} />
		</div>

		{#if data.assigned.length}
			<div class="s-4 m-12" id="assigned">
				<Card title="Assigned to you" figure={assignedLeft} pad="flush">
					<AssignedList items={data.assigned} />
				</Card>
			</div>
		{:else}
			<div class="s-4 m-12">{@render library()}</div>
		{/if}

		{#if data.jobs.length}
			<div class="{data.assigned.length ? 's-8' : 's-12'} m-12">
				<Card
					tour="job-progress"
					title={mineJobs.length ? 'Your jobs' : 'The jobs'}
					pad="flush"
					link={{ href: '/my/learn/paths', label: 'All jobs' }}
				>
					<JobProgress jobs={shownJobs} others={otherJobs} {practice} />
				</Card>
			</div>
		{/if}

		{#if data.assigned.length}
			<div class="{data.jobs.length ? 's-4' : 's-12'} m-12">{@render library()}</div>
		{/if}

		{#if data.learn}
			<div class="s-12">
				<LearnSunday learn={data.learn} />
			</div>
		{/if}

		<div class="s-12" data-tour="academy-help">
			{#if onTeam}
				<!-- The one help door (DESIGN.md "One help door"): a quiet line, not a card. -->
				<p class="more-link">Something's wrong on a Sunday? <a href="/my/help">Get help now</a>.</p>
			{:else}
				<p class="more-link">
					Something's wrong? <a href={data.guides.troubleHref}>The troubleshooting guides</a>.
				</p>
			{/if}
		</div>

		{#if data.inviteChurchfront}
			<div class="s-12"><ChurchfrontCard /></div>
		{/if}
	</div>
</div>
