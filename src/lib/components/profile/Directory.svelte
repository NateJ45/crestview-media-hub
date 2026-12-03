<script lang="ts">
	// Team directory: a section per team (AV, Creative, Worship, Youth social; leads first, and
	// someone on two teams shows in both), then Church staff. Filter chips by job and for AV
	// leaders, a name box, and one person's profile in a sheet or side panel. The open
	// person is in the address (?who=), so search results and links can point at them.
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import { faceFor } from '#lib/components/ui/face-for.js';
	import ProfilePanel from './ProfilePanel.svelte';
	import StaffList from './StaffList.svelte';
	import { filterStaff, type StaffMember } from '#lib/church-staff.js';
	import {
		Avatar,
		Badge,
		Button,
		DataTable,
		EmptyState,
		FilterBar,
		PageHeader,
		SectionHeader,
		Sheet
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import { listFlip, rise } from '#lib/motion.js';
	import {
		faceKey,
		filterPeople,
		JOB_ICONS,
		type DirectoryFilter,
		type DirectoryPerson
	} from '#lib/profiles.js';
	import { TEAM_LABELS, type TeamId } from '#lib/teams.js';

	let {
		data
	}: {
		data: {
			people: DirectoryPerson[];
			/** The published Church staff list (README "Profiles and team directory"), or []. */
			staff?: StaffMember[];
			mineEmpty: boolean;
			moderate: boolean;
			peopleLink: boolean;
		};
	} = $props();

	let filter = $state<DirectoryFilter>('all');
	let query = $state('');

	// A chip only for a job somebody on the list has.
	const chips = $derived.by(() => {
		const jobs = new Map<string, { id: DirectoryFilter; label: string; tone: string }>();
		for (const p of data.people)
			for (const j of p.jobs) jobs.set(j.job, { id: j.job, label: j.label, tone: j.tone });
		const order = Object.keys(JOB_ICONS);
		return [
			{ id: 'all' as DirectoryFilter, label: 'Everyone', tone: '' },
			...(data.people.some((p) => p.coordinator)
				? [{ id: 'coordinators' as DirectoryFilter, label: 'AV leaders', tone: '' }]
				: []),
			...[...jobs.values()].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
		];
	});
	const shown = $derived(filterPeople(data.people, filter, query));
	const TEAMS: readonly TeamId[] = ['av', 'creative', 'worship', 'youth'];
	// One group per team that has anyone shown; the team's leads first, then by name.
	const groups = $derived(
		TEAMS.map((team) => ({
			team,
			people: shown
				.filter((p) => p.teams.includes(team))
				.sort(
					(a, b) =>
						Number(b.leads.includes(team)) - Number(a.leads.includes(team)) ||
						a.name.localeCompare(b.name, 'en-US')
				)
		})).filter((g) => g.people.length)
	);
	// Staff hold no jobs and are not coordinators, so a job or Coordinators filter hides them;
	// the name box finds them by name or job title.
	const staffShown = $derived(filter === 'all' ? filterStaff(data.staff ?? [], query) : []);

	const who = $derived(faceKey(page.url.searchParams.get('who') ?? ''));
	const selected = $derived(data.people.find((p) => faceKey(p.rota) === who) ?? null);
	// Kept while the panel slides away.
	let last = $state<DirectoryPerson | null>(null);
	$effect(() => {
		if (selected) last = selected;
	});
	const panel = $derived(selected ?? last);

	// From 1024px the team is a table with fixed columns: name, jobs (three chips at most, then
	// "+n"), role and note. Narrower, it is the compact list, whose jobs are a row of icons.
	const MAX_JOBS = 3;
	const columns: Column<DirectoryPerson>[] = [
		{
			key: 'name',
			label: 'Name',
			type: 'custom',
			role: 'primary',
			value: (p) => p.name,
			sortable: true
		},
		{ key: 'jobs', label: 'Jobs', type: 'custom' },
		{ key: 'role', label: 'Role', type: 'custom' },
		{ key: 'does', label: 'Note', type: 'text', value: (p) => p.does ?? '' }
	];
	const levelWord = (j: DirectoryPerson['jobs'][number]) =>
		j.level === 'trained' ? 'trained' : 'training';

	const hrefFor = (p: DirectoryPerson) => `/my/team?who=${encodeURIComponent(p.rota)}`;
	// SvelteKit 3: `reset: false` replaces noScroll and keepFocus. Opening adds a history
	// entry so the browser's Back button closes the profile; closing replaces it, so
	// Back never reopens it.
	const stay = { reset: false };
	function openPerson(e: MouseEvent, p: DirectoryPerson) {
		if (e.metaKey || e.ctrlKey || e.shiftKey) return;
		e.preventDefault();
		void goto(hrefFor(p), stay);
	}
	function setOpen(open: boolean) {
		if (!open && who) void goto('/my/team', { ...stay, replaceState: true });
	}
</script>

<div class="page-wrap page-col">
	<PageHeader
		title="Team directory"
		lede="Who is who, and what everyone does. Contact details show only where someone chose to share them."
		status="{data.people.length} {data.people.length === 1 ? 'person' : 'people'}"
	/>

	{#if data.mineEmpty}
		<div class="prompt" data-tour="my-profile-prompt" transition:rise>
			<p>
				<strong>Your card is only your initial so far.</strong> Add a picture or a line about you, so
				new people know who is who.
			</p>
			<Button href="/my/details#profile" variant="secondary" icon="user">Set up my profile</Button>
		</div>
	{/if}

	<FilterBar
		label="Search and filter the team"
		qTour="directory-find"
		filtersTour="directory-filters"
		searchLabel="Find by name"
		placeholder="Find by name"
		bind:q={query}
		filters={[
			{
				key: 'show',
				label: 'Show',
				any: 'Everyone',
				value: filter === 'all' ? '' : filter,
				onpick: (v) => (filter = (v || 'all') as DirectoryFilter),
				options: chips.filter((c) => c.id !== 'all').map((c) => ({ value: c.id, label: c.label }))
			}
		]}
	/>

	<p class="visually-hidden" role="status">
		{shown.length}
		{shown.length === 1 ? 'person' : 'people'} shown
	</p>

	{#if groups.length}
		{#each groups as g, gi (g.team)}
			<section class="team" aria-labelledby="team-{g.team}">
				<SectionHeader
					title="{TEAM_LABELS[g.team]} team"
					id="team-{g.team}"
					count={g.people.length}
				/>
				<div class="table" data-tour={gi === 0 ? 'person-card' : undefined}>
					<DataTable
						{columns}
						rows={g.people}
						rowKey={(p) => p.rota}
						caption="{TEAM_LABELS[g.team]} team"
						sticky={false}
						onrowclick={(p) => void goto(hrefFor(p), stay)}
					>
						{#snippet cell(p, col)}
							{#if col.key === 'name'}
								<span class="who">
									<Avatar name={p.name} face={faceFor(p.rota)} size={40} />
									<span class="names">
										<span class="name">{p.name}{p.you ? ' (you)' : ''}</span>
									</span>
								</span>
							{:else if col.key === 'jobs'}
								{#if p.jobs.length}
									<span class="jchips">
										{#each p.jobs.slice(0, MAX_JOBS) as j (j.job)}
											<span
												class="jchip"
												class:learning={j.level === 'training'}
												style:--c="var(--{j.tone})"
												style:--bg="var(--{j.tone}bg)"
											>
												<Icon name={JOB_ICONS[j.job]} size={14} stroke={2.2} />
												{j.label}<span class="visually-hidden">, {levelWord(j)}</span>
											</span>
										{/each}
										{#if p.jobs.length > MAX_JOBS}
											<span class="jchip more">
												+{p.jobs.length - MAX_JOBS}<span class="visually-hidden">
													more: {p.jobs
														.slice(MAX_JOBS)
														.map((j) => j.label)
														.join(', ')}
												</span>
											</span>
										{/if}
									</span>
								{:else}
									<span class="sub">No jobs yet</span>
								{/if}
							{:else if col.key === 'role'}
								<span class="tags">
									{#each p.tags as t (t)}<Badge tone="info">{t}</Badge>{/each}
								</span>
							{/if}
						{/snippet}
					</DataTable>
				</div>
				<ul class="rows">
					{#each g.people as p, n (p.rota)}
						<li
							data-tour={gi === 0 && n === 0 ? 'person-card' : undefined}
							animate:listFlip
							in:rise={{ duration: 160 }}
						>
							<a class="person" href={hrefFor(p)} onclick={(e) => openPerson(e, p)}>
								<Avatar name={p.name} face={faceFor(p.rota)} size={40} />
								<span class="names">
									<span class="name">{p.name}{p.you ? ' (you)' : ''}</span>
									<span class="sub">
										{#if p.jobs.length}
											<span class="icons">
												{#each p.jobs as j (j.job)}
													<span
														class="ji"
														class:learning={j.level === 'training'}
														style:--c="var(--{j.tone})"
														style:--bg="var(--{j.tone}bg)"
														title="{j.label}, {levelWord(j)}"
													>
														<Icon name={JOB_ICONS[j.job]} size={14} stroke={2.2} />
														<span class="visually-hidden">{j.label}, {levelWord(j)}</span>
													</span>
												{/each}
											</span>
										{:else}
											No jobs yet
										{/if}
									</span>
								</span>
								<span class="tags">
									{#each p.tags as t (t)}<Badge tone="info">{t}</Badge>{/each}
								</span>
								<span class="go" aria-hidden="true"><Icon name="chevron" size={18} /></span>
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{/each}
	{:else if staffShown.length}
		<!-- Only staff match the name box: no empty state above them. -->
	{:else if data.people.length}
		<EmptyState title="Nobody matches that" icon="search">
			Try another job, or clear the name box.
		</EmptyState>
	{:else}
		<EmptyState title="Nobody is listed yet" icon="team">
			People show here once they are on the Roster.
		</EmptyState>
	{/if}

	{#if staffShown.length}
		<div transition:rise>
			<StaffList staff={staffShown} />
		</div>
	{/if}
</div>

<Sheet bind:open={() => !!selected, setOpen} title={panel?.name ?? 'Profile'} side="right">
	{#if panel}
		<ProfilePanel person={panel} moderate={data.moderate} peopleLink={data.peopleLink} />
	{/if}
</Sheet>

<style>
	.team {
		display: grid;
		gap: var(--s-3);
	}
	.team + .team {
		margin-top: var(--s-4);
	}
	.prompt {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3) var(--s-4);
		padding: var(--s-4) var(--s-5);
		border-radius: var(--r-lg);
		background: var(--accbg);
	}
	.prompt p {
		flex: 1 1 240px;
		margin: 0;
	}
	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
		overflow: clip;
	}
	li + li {
		border-top: 1px solid var(--ln);
	}
	.person {
		display: grid;
		grid-template-columns: 40px minmax(0, 1fr) auto 18px;
		align-items: center;
		gap: var(--s-3);
		min-height: 64px;
		padding: var(--s-2) var(--s-4);
		color: var(--ink);
		text-decoration: none;
		transition: background var(--dur-1) var(--ease-out);
	}
	.person:hover {
		background: var(--accbg);
	}
	.person:active {
		background: var(--accbg);
	}
	.names {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.name {
		font-weight: var(--w-bold);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.sub {
		color: var(--ink3);
		font-size: var(--t-sm);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--s-1);
	}
	.go {
		color: var(--ink3);
		display: grid;
		place-items: center;
	}
	/* Compact list: the jobs are a row of icons in their colours (words for screen readers and on
	   hover), so a person with four jobs still shows four. */
	.sub {
		display: flex;
		align-items: center;
		gap: var(--s-1);
	}
	.icons {
		display: inline-flex;
		gap: var(--s-1);
	}
	.ji {
		display: inline-grid;
		place-items: center;
		width: 24px;
		height: 24px;
		border-radius: var(--r-sm);
		border: 1.5px solid transparent;
		background: var(--bg);
		color: var(--c);
	}
	.ji.learning {
		background: transparent;
		border: 1.5px dashed var(--c);
	}
	/* Wide: a table with fixed columns, so every row lines up. */
	.table {
		display: none;
	}
	.table .tags {
		justify-content: flex-start;
	}
	.jchips {
		display: flex;
		/* One line on wide screens; wraps rather than spills when the fixed column is narrow. */
		flex-wrap: wrap;
		gap: var(--s-1h);
	}
	.jchip {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		min-height: 26px;
		padding: 0 var(--s-2h);
		border: 1.5px solid transparent;
		border-radius: var(--r-pill);
		background: var(--bg);
		color: var(--c);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		white-space: nowrap;
	}
	.jchip.learning {
		background: transparent;
		border: 1.5px dashed var(--c);
	}
	.jchip.more {
		background: var(--sf2);
		color: var(--ink2);
	}
	.who {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	@media (min-width: 1024px) {
		.table {
			display: block;
		}
		/* The same column widths in every team's table, so the sections line up. */
		.table :global(table) {
			table-layout: fixed;
		}
		.table :global(tr > :nth-child(1)) {
			width: 22%;
		}
		.table :global(tr > :nth-child(2)) {
			width: 36%;
		}
		.table :global(tr > :nth-child(3)) {
			width: 24%;
		}
		.rows {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.person {
			transition: none;
		}
	}
</style>
