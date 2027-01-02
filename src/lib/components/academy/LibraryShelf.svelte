<script lang="ts">
	// One shelf of the Academy Library (DESIGN.md "Library"): a job (or "For everyone") with its
	// courses as cards, easiest first, then ONE list under them: practice, guides to learn from and
	// guides that fix things in one run, each row saying its kind (the Planning Center resources list:
	// one list, a word on every row, no second layer of heads) and what you get from it, with your own
	// progress at the right. Two columns from 1024px. On a job's shelf the list is capped at
	// `cap` with the shelf's own "Open shelf" link for the rest; "For everyone" shows all of it; a
	// shelf opened on its own (`?job=`) passes no cap.
	import CourseCard from '#lib/components/courses/CourseCard.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { Badge, Card, ListRow } from '#lib/components/ui/index.js';
	import { TRAINING_INFO } from '#lib/admin-info.js';
	import {
		KIND_SEM,
		kindWord,
		libraryHref,
		type LibraryItem,
		type Shelf
	} from '#lib/academy-library.js';
	import type { CourseProgress } from '#lib/courses.js';
	import { plainJob } from '#lib/job-plain.js';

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
	const job = $derived(shelf.id === 'everyone' || shelf.id === 'worship' ? null : shelf.id);
	const cut = <T,>(list: T[]) => (cap ? list.slice(0, cap) : list);
	// One list: practice, then guides, then fixes. A row says its kind and what it teaches; "For
	// everyone" keeps the jobs between them.
	const rows = $derived([...shelf.practice, ...shelf.learn, ...shelf.fix]);
	const rowMeta = (i: LibraryItem) =>
		[
			kindWord(i.kind),
			job
				? ''
				: i.jobs.length > 3
					? 'Every job'
					: i.jobs.map((j) => TRAINING_INFO[j].job).join(', '),
			i.summary
		]
			.filter(Boolean)
			.join(' · ');
	const slug = (id: string) => id.replace(/^course:/, '');
</script>

<section class="shelf stack" aria-labelledby="shelf-{shelf.id}" data-shelf={shelf.id}>
	{#if otherTeams}
		<p class="other-teams" role="heading" aria-level="2">Other teams</p>
	{/if}
	<header class="head">
		<h2 id="shelf-{shelf.id}">{shelf.label}</h2>
		<span class="count">{shelf.count}</span>
		{#if shelf.mine}<Badge tone="info">Your job</Badge>{/if}
		{#if job}<span class="what">{plainJob(job)}</span>{/if}
		{#if cap && job}
			<a class="all tap-hit" href={libraryHref({ job })}>
				Open <span class="visually-hidden">the {shelf.label}</span> shelf
				<Icon name="chevron" size={16} stroke={2.4} />
			</a>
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

	{#if rows.length}
		<Card pad="flush" label="{shelf.label}: practice and guides">
			<ul class="ui-list" class:two-up={rows.length > 1} data-vt-cards>
				{#each job ? cut(rows) : rows as i (i.id)}
					{#snippet state()}
						<Badge tone={i.state === 'Passed' || i.state === 'Read' ? 'ok' : 'info'}>
							{i.state}
						</Badge>
					{/snippet}
					<ListRow
						title={i.title}
						meta={rowMeta(i)}
						metaLines="all"
						sem={KIND_SEM[i.kind]}
						href={i.href}
						size="dense"
						trailing={i.state ? state : undefined}
					/>
				{/each}
			</ul>
		</Card>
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
	/* A shelf is a small grey label and its count, not a heading with a tile (calmer hub). */
	h2 {
		margin: 0;
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--ink3);
	}
	.count {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	/* What the job is, for somebody who does not know its name yet. */
	.what {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (max-width: 639.98px) {
		/* On a line of its own under the name. */
		.what {
			order: 1;
			flex: 1 1 100%;
			margin-block-start: calc(var(--s-1) * -1);
		}
	}
	.all {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		margin-inline-start: auto;
		text-decoration: none;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	/* The link is one text line: its touch target grows to 44px without moving anything. */
	.all::after {
		content: '';
		position: absolute;
		inset: calc(-1 * var(--s-3)) calc(-1 * var(--s-2));
	}
	/* Two columns with an odd last row: it takes the whole line rather than leave a hole. */
	@media (min-width: 1024px) {
		.shelf :global(.two-up > li:last-child:nth-child(odd)) {
			grid-column: 1 / -1;
			border-inline-end: 0;
		}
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
</style>
