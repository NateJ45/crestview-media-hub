<script lang="ts">
	// One shelf of the Academy Library (DESIGN.md "Library"): a job (or "For everyone") with its
	// courses as cards, easiest first, then three short lists side by side: practice, guides to
	// learn from, and guides that fix things. Lists are capped at `cap` rows with a link to the
	// rest; a shelf opened on its own (`?job=`) passes no cap.
	import CourseCard from '#lib/components/courses/CourseCard.svelte';
	import { Badge, Card, IconTile, ListRow } from '#lib/components/ui/index.js';
	import { TRAINING_INFO } from '#lib/admin-info.js';
	import { KIND_SEM, itemMeta, libraryHref, type Shelf } from '#lib/academy-library.js';
	import type { CourseProgress } from '#lib/courses.js';

	type Tone = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	let {
		shelf,
		courses,
		cap,
		otherTeams = false
	}: {
		shelf: Shelf;
		/** The first shelf of a team the person is not on: "Other teams" goes over it (slice 5). */
		otherTeams?: boolean;
		/** Course card details by slug. */
		courses: ReadonlyMap<
			string,
			{
				level: string;
				lessons: number;
				minutes: number;
				tone: Tone | null;
				jobLabel: string | null;
				progress: CourseProgress;
			}
		>;
		cap?: number;
	} = $props();

	const tone = $derived(
		shelf.id === 'everyone' || shelf.id === 'worship'
			? null
			: (TRAINING_INFO[shelf.id].tone as Tone)
	);
	const sem = $derived(tone ? `job-${tone}` : 'courses');
	const job = $derived(shelf.id === 'everyone' || shelf.id === 'worship' ? null : shelf.id);
	const cut = <T,>(list: T[]) => (cap ? list.slice(0, cap) : list);
	// "All 12" goes to the table of that kind for this job.
	const more = (n: number, kind: 'guide' | 'practice') =>
		cap && n > cap ? { href: libraryHref({ kind, job }), label: `All ${n}` } : undefined;
	const lists = $derived(
		[
			{
				id: 'practice',
				title: 'Practice',
				sem: 'practice',
				items: shelf.practice,
				link: more(shelf.practice.length, 'practice')
			},
			{
				id: 'learn',
				title: 'Guides',
				sem: 'guides',
				items: shelf.learn,
				link: more(shelf.learn.length, 'guide')
			},
			{
				id: 'fix',
				title: 'Fix it',
				sem: 'help',
				items: shelf.fix,
				link: more(shelf.fix.length, 'guide')
			}
		].filter((l) => l.items.length)
	);
	const slug = (id: string) => id.replace(/^course:/, '');
</script>

<section class="shelf stack" aria-labelledby="shelf-{shelf.id}" data-shelf={shelf.id}>
	{#if otherTeams}
		<p class="other-teams" role="heading" aria-level="2">Other teams</p>
	{/if}
	<header class="head">
		<IconTile {sem} />
		<h2 id="shelf-{shelf.id}">{shelf.label}</h2>
		<span class="count">{shelf.count}</span>
		{#if shelf.mine}<Badge tone="info">Your job</Badge>{/if}
		{#if cap && job}
			<a class="all" href={libraryHref({ job })}>Open the {shelf.label} shelf</a>
		{/if}
	</header>

	{#if shelf.courses.length}
		<ul class="courses" role="list" aria-label="{shelf.label} courses" data-vt-cards>
			{#each cut(shelf.courses) as i (i.id)}
				{@const c = courses.get(slug(i.id))}
				{#if c}
					<CourseCard
						href={i.href}
						title={i.title}
						summary={i.summary}
						level={c.level}
						lessons={c.lessons}
						minutes={c.minutes}
						tone={c.tone}
						jobLabel={c.jobLabel}
						progress={c.progress}
					/>
				{/if}
			{/each}
		</ul>
	{/if}

	{#if shelf.courses.length && cap && shelf.courses.length > cap}
		<a class="allc" href={libraryHref({ kind: 'course', job })}>
			All {shelf.courses.length} courses
		</a>
	{/if}

	{#if lists.length}
		<div class="lists">
			{#each lists as l (l.id)}
				<Card
					title={l.title}
					sem={l.sem}
					level={3}
					pad="flush"
					figure={l.items.length}
					link={l.link}
				>
					<ul class="ui-list" data-vt-cards>
						{#each cut(l.items) as i (i.id)}
							<ListRow title={i.title} meta={itemMeta(i)} href={i.href} sem={KIND_SEM[i.kind]} />
						{/each}
					</ul>
				</Card>
			{/each}
		</div>
	{/if}
</section>

<style>
	/* Over the shelves of teams the person is not on (docs/TEAM-AUDIENCES-PLAN.md slice 5). */
	.other-teams {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	/* Air between shelves (on top of the page's stack gap); a shelf's own rows keep the gutter. */
	.shelf {
		scroll-margin-top: var(--s-6);
		gap: var(--gutter);
	}
	.shelf:not(:first-child) {
		margin-block-start: var(--s-4);
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
	}
	h2 {
		margin: 0;
		font-size: var(--t-xl);
	}
	.count {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	.all {
		position: relative;
		margin-inline-start: auto;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	/* The link is one text line: its touch target grows to 44px without moving anything. */
	.all::after {
		content: '';
		position: absolute;
		inset: calc(-1 * var(--s-3)) calc(-1 * var(--s-2));
	}
	/* auto-fit: a shelf with three courses fills a wide screen instead of leaving a blank band. */
	.courses {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
		gap: var(--gutter);
	}
	.allc {
		align-self: start;
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		font-weight: var(--w-semi);
	}
	.lists {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
		gap: var(--gutter);
		align-items: start;
	}
</style>
