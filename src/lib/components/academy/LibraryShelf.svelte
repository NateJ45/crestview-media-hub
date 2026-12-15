<script lang="ts">
	// One shelf of the Academy Library (DESIGN.md "Library"): a job (or "For everyone") with its
	// courses as cards, easiest first, then ONE panel of up to three columns under small heads:
	// practice, guides to learn from, and guides that fix things. A shelf with one list lays its
	// rows out in columns, so it never becomes a thin full-width list. Rows are a title only (the
	// shelf already names the job and the head names the kind); "For everyone" keeps the jobs.
	// Lists are capped at `cap` rows with a link to the rest; a shelf opened on its own
	// (`?job=`) passes no cap.
	import CourseCard from '#lib/components/courses/CourseCard.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { Badge, Card, ListRow } from '#lib/components/ui/index.js';
	import { TRAINING_INFO } from '#lib/admin-info.js';
	import { itemMeta, libraryHref, type Shelf } from '#lib/academy-library.js';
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
		<h2 id="shelf-{shelf.id}">{shelf.label}</h2>
		<span class="count">{shelf.count}</span>
		{#if shelf.mine}<Badge tone="info">Your job</Badge>{/if}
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

	{#if lists.length}
		<Card pad="flush" label="{shelf.label}: practice and guides">
			<div class="cols" class:solo={lists.length === 1}>
				{#each lists as l (l.id)}
					<div class="col">
						<div class="colhead">
							<h3>{l.title}</h3>
							<span class="count">{l.items.length}</span>
							{#if l.link}<a class="more tap-hit" href={l.link.href}>{l.link.label}</a>{/if}
						</div>
						<ul class="ui-list rows" data-vt-cards>
							{#each cut(l.items) as i (i.id)}
								<ListRow
									title={i.title}
									meta={job ? undefined : itemMeta(i)}
									href={i.href}
									size="dense"
								/>
							{/each}
						</ul>
					</div>
				{/each}
			</div>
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
	/* The lists: columns in one panel, a hairline between them. */
	.cols {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
		overflow: hidden;
	}
	.col {
		min-width: 0;
		margin-inline-start: -1px;
		border-inline-start: 1px solid var(--ln);
	}
	.colhead {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--row-list);
		padding: var(--s-2) var(--card-pad) 0;
	}
	h3 {
		margin: 0;
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--ink3);
	}
	.more {
		margin-inline-start: auto;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	/* One list alone: its rows run in columns across the panel. */
	.solo .rows {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
	}
	.solo .rows > :global(li) {
		border-top: 0;
	}
</style>
