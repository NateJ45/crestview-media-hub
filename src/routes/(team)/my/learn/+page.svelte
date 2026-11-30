<script lang="ts">
	// The Academy home. One lead (carry on with what you started), your level, the quick fixes
	// and your jobs. The tabs above are the way to every other kind of help, so there is no second
	// grid of them here. See docs/DESIGN.md "Academy".
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import JobProgress from '#lib/components/academy/JobProgress.svelte';
	import LeadCard from '#lib/components/academy/LeadCard.svelte';
	import GameStrip from '#lib/components/game/GameStrip.svelte';
	import ChurchfrontCard from '#lib/components/team/ChurchfrontCard.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { Button, Card, ListRow } from '#lib/components/ui/index.js';
	import { openSearch } from '#lib/components/wiki/search-state.svelte.js';
	import { can } from '#lib/capabilities.js';
	import { PROBLEM_FORM_URL } from '#lib/team.js';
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
</script>

<Seo title="Academy" noindex />

<div class="page-wrap page-col">
	<AcademyHeader current="/my/learn" lede="Your next step, your level and the quick fixes.">
		{#snippet actions()}
			<Button variant="secondary" icon="search" onclick={() => openSearch()}>
				Search the Academy
			</Button>
		{/snippet}
	</AcademyHeader>

	<div class="dash">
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

		{#if data.xp}
			<div class="s-12"><GameStrip xp={data.xp} name={data.name} showNext={false} /></div>
		{/if}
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

		<div class="{data.jobs.length ? 's-4' : 's-12'} m-12 dash-col phone-hide">
			{#if data.guides.recent.length}
				<Card title="New in the guides" pad="flush" link={{ href: '/wiki', label: 'All guides' }}>
					<ul class="ui-list">
						{#each data.guides.recent.slice(0, 3) as p (p.slug)}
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
