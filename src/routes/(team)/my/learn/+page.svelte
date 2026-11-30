<script lang="ts">
	// The Academy home. One lead (carry on with what you started), then the quick fixes, your
	// jobs, and every kind of help as a tile. See docs/DESIGN.md "Academy".
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import KindTiles, { type Kind } from '#lib/components/academy/KindTiles.svelte';
	import JobProgress from '#lib/components/academy/JobProgress.svelte';
	import LeadCard from '#lib/components/academy/LeadCard.svelte';
	import GameStrip from '#lib/components/game/GameStrip.svelte';
	import ChurchfrontCard from '#lib/components/team/ChurchfrontCard.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { Button, Card, ListRow, Ring } from '#lib/components/ui/index.js';
	import { openSearch } from '#lib/components/wiki/search-state.svelte.js';
	import { can } from '#lib/capabilities.js';
	import { PROBLEM_FORM_URL, shortDate } from '#lib/team.js';
	import { relativeDate } from '#lib/wiki/reader.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const onTeam = $derived(can(data.myRoles, 'team.enter'));
	const problemHref = $derived(onTeam && data.formsInApp ? '/my/problem' : PROBLEM_FORM_URL);
	// Your jobs lead; the others fold away so six cards of "Job path" links never bury the page.
	const mineJobs = $derived(data.jobs.filter((j) => j.mine));
	const otherJobs = $derived(mineJobs.length ? data.jobs.filter((j) => !j.mine) : []);
	const shownJobs = $derived(mineJobs.length ? mineJobs : data.jobs);
	const stepHref = $derived(data.step ? `/my/learn/paths?job=${data.step.job}` : '');

	// The one thing to do next: the course on the go, else your next path step, else a course
	// you have not begun.
	const lead = $derived(
		data.resume
			? {
					heading: 'Continue where you left off',
					title: data.resume.title,
					note: 'Course',
					bar: { value: data.resume.done, max: data.resume.total, label: 'Lessons done' },
					href: data.resume.href,
					action: data.resume.next
				}
			: data.step
				? {
						heading: 'Your next step',
						title: data.step.title,
						note: `${data.step.label} path, ${data.step.kind.toLowerCase()}. ${data.step.who}`,
						bar: { value: data.step.done, max: data.step.total, label: `${data.step.label} path` },
						href: stepHref,
						action: 'Open my path'
					}
				: data.start
					? {
							heading: 'Start here',
							title: data.start.title,
							note: data.start.summary,
							bar: null,
							href: `/my/learn/c/${data.start.slug}`,
							action: 'Start the course'
						}
					: null
	);

	const kinds = $derived<Kind[]>([
		{
			href: '/my/learn/courses',
			title: 'Courses and quizzes',
			meta: data.courses.total
				? `${data.courses.passed} of ${data.courses.total} passed`
				: 'Being written',
			icon: 'play',
			tone: 'info'
		},
		...(onTeam
			? [
					{
						href: '/my/learn/paths',
						title: 'Job paths',
						meta: 'Step by step, one job at a time',
						icon: 'route' as const,
						tone: 'info' as const
					}
				]
			: []),
		{
			href: '/wiki',
			title: 'Guides',
			meta: `${data.guides.count} ${data.guides.count === 1 ? 'guide' : 'guides'}`,
			icon: 'book',
			tone: 'neutral'
		},
		...(onTeam
			? [
					{
						href: '/my/checklist',
						title: 'Checklists',
						meta: data.checklist?.steps
							? `${shortDate(data.checklist.date)}: ${data.checklist.done} of ${data.checklist.steps} ticked`
							: 'Your steps for a Sunday',
						icon: 'list' as const,
						tone: 'neutral' as const
					}
				]
			: []),
		...(can(data.myRoles, 'practice.play')
			? [
					{
						href: '/my/learn/practice',
						title: 'Practice',
						meta: 'Short warm-ups, whenever you like',
						icon: 'play' as const,
						tone: 'neutral' as const
					}
				]
			: []),
		{
			href: data.guides.troubleHref,
			title: 'Troubleshooting',
			meta: data.guides.fixCount
				? `${data.guides.fixCount} ${data.guides.fixCount === 1 ? 'fix' : 'fixes'}`
				: 'When something is wrong',
			icon: 'wrench',
			tone: 'warn'
		},
		{
			href: '/my/learn/churchfront',
			title: 'Churchfront',
			meta: 'Free video training library',
			icon: 'video',
			tone: 'neutral'
		}
	]);
</script>

<Seo title="Academy" noindex />

<div class="page-wrap page-col">
	<AcademyHeader
		current="/my/learn"
		lede="Everything for learning the jobs: courses, guides, checklists and fixes."
	>
		{#snippet actions()}
			<Button variant="secondary" icon="search" onclick={() => openSearch()}>
				Search the Academy
			</Button>
		{/snippet}
	</AcademyHeader>

	<div class="dash">
		{#if data.xp}
			<div class="s-12"><GameStrip xp={data.xp} name={data.name} /></div>
		{/if}
		<div class="s-8 m-12 dash-col">
			<LeadCard
				{lead}
				next={data.resume && data.step ? { label: data.step.label, href: stepHref } : null}
			/>
		</div>

		<div class="s-4 m-12 dash-col">
			<Card tour="academy-help" title="Something's wrong?" tone="warn" pad="flush">
				<ul class="ui-list">
					{#each data.guides.fixes as f (f.href)}
						<ListRow title={f.title} href={f.href} />
					{/each}
					<ListRow
						title="Every troubleshooting guide"
						meta="Sound, slides, stream, cameras"
						href={data.guides.troubleHref}
					/>
					<ListRow
						title="Report a problem from Sunday"
						meta={onTeam && data.formsInApp ? 'A short form' : 'A short form, opens in a new tab'}
						href={problemHref}
					/>
				</ul>
			</Card>
		</div>

		<div class="s-12">
			<KindTiles {kinds} />
		</div>

		{#if data.jobs.length}
			<div class="s-8 m-12">
				<Card tour="job-progress" title="Your progress by job" pad="flush">
					{#snippet action()}
						{#if data.formsInApp}
							<Button variant="quiet" href="/my/training">Tell us what you can do</Button>
						{/if}
					{/snippet}
					<JobProgress jobs={shownJobs} others={otherJobs} />
				</Card>
			</div>
		{/if}

		<div class="{data.jobs.length ? 's-4' : 's-12'} m-12 dash-col">
			{#if shownJobs.length || data.courses.rings.length}
				<Card title="Progress at a glance" pad="md">
					{#if shownJobs.length}
						<p class="ring-h">Job paths</p>
						<ul class="ring-list">
							{#each shownJobs as j (j.job)}
								<li>
									<a href="/my/learn/paths?job={j.job}" class="ring-link">
										<Ring
											value={j.done}
											max={j.total}
											label="{j.label} path"
											unit="steps done"
											size={64}
											color="var(--{j.tone})"
											sub={j.label}
										/>
									</a>
								</li>
							{/each}
						</ul>
					{/if}
					{#if data.courses.rings.length}
						<p class="ring-h">Courses</p>
						<ul class="ring-list">
							{#each data.courses.rings as c (c.slug)}
								<li>
									<a href="/my/learn/c/{c.slug}" class="ring-link">
										<Ring
											value={c.done}
											max={c.total}
											label="{c.title} lessons"
											unit="lessons done"
											size={64}
											sub={c.passed ? `${c.title}, passed` : c.title}
										/>
									</a>
								</li>
							{/each}
						</ul>
					{/if}
				</Card>
			{/if}
			{#if data.guides.recent.length}
				<Card title="New in the guides" pad="flush" link={{ href: '/wiki', label: 'All guides' }}>
					<ul class="ui-list">
						{#each data.guides.recent as p (p.slug)}
							<ListRow title={p.title} meta={relativeDate(p.updatedAt)} href="/wiki/{p.slug}" />
						{/each}
					</ul>
				</Card>
			{/if}
		</div>

		{#if data.inviteChurchfront}
			<div class="s-12"><ChurchfrontCard /></div>
		{/if}
	</div>
</div>
