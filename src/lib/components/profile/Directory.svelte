<script lang="ts">
	// Team directory (DESIGN.md "Team directory"): a section per team (AV, Creative, Worship,
	// Youth social; leads first, and someone on two teams shows in both), then Church staff. One
	// card a person, the same markup at every width: a grid of cards that fills the page from
	// 640px, one list on a phone. Chips with counts filter by job and for AV leaders, a name box
	// finds by name, and one person's profile opens in a sheet or side panel. The open person is
	// in the address (?who=), so search results and links can point at them.
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import { faceFor } from '#lib/components/ui/face-for.js';
	import { contextMenu, copyText, linkMenu } from '#lib/components/ui/context-menu.svelte.js';
	import JobChips from './JobChips.svelte';
	import ProfilePanel from './ProfilePanel.svelte';
	import StaffList from './StaffList.svelte';
	import { filterStaff, type StaffMember } from '#lib/church-staff.js';
	import {
		Avatar,
		Button,
		Chip,
		ChipRow,
		EmptyState,
		FilterBar,
		PageHeader,
		SectionHeader,
		Sheet
	} from '#lib/components/ui/index.js';
	import { rise } from '#lib/motion.js';
	import { viewParam } from '#lib/view-param.js';
	import {
		DIRECTORY_SORTS,
		faceKey,
		filterPeople,
		inTeam,
		JOB_ICONS,
		telHref,
		type DirectoryFilter,
		type DirectoryPerson
	} from '#lib/profiles.js';
	import { TEAM_LABELS, type TeamId } from '#lib/teams.js';

	let {
		data
	}: {
		data: {
			people: DirectoryPerson[];
			/** The published Church staff list (docs/REFERENCE.md "Profiles and team directory"), or []. */
			staff?: StaffMember[];
			mineEmpty: boolean;
			moderate: boolean;
			peopleLink: boolean;
		};
	} = $props();

	const TEAMS: readonly TeamId[] = ['av', 'creative', 'worship', 'youth'];
	// Team, job and sort are views of the list already loaded, so they live in the address and
	// never ask the server (view-param.ts).
	const team = $derived(viewParam(page.url, 'team', ['all', ...TEAMS] as const, 'all'));
	const filter = $derived(
		viewParam<DirectoryFilter>(
			page.url,
			'job',
			['all', 'coordinators', ...(Object.keys(JOB_ICONS) as (keyof typeof JOB_ICONS)[])],
			'all'
		)
	);
	const sort = $derived(viewParam(page.url, 'sort', DIRECTORY_SORTS, 'team'));
	const here = $derived(inTeam(data.people, team));
	function view(key: 'team' | 'job' | 'sort', value: string) {
		const url = new URL(page.url.href);
		if (value === 'all' || (key === 'sort' && value === 'team')) url.searchParams.delete(key);
		else url.searchParams.set(key, value);
		// A job of the other team would show nobody.
		if (key === 'team') url.searchParams.delete('job');
		void goto(url.pathname + url.search, { reset: false, replaceState: true });
	}
	let query = $state('');

	// A chip only for a job somebody on the list has, each with how many it would show.
	const chips = $derived.by(() => {
		const jobs = new Map<string, { id: DirectoryFilter; label: string; tone: string }>();
		for (const p of here)
			for (const j of p.jobs) jobs.set(j.job, { id: j.job, label: j.label, tone: j.tone });
		const order = Object.keys(JOB_ICONS);
		return [
			{ id: 'all' as DirectoryFilter, label: 'Everyone', tone: '' },
			...(here.some((p) => p.coordinator)
				? [{ id: 'coordinators' as DirectoryFilter, label: 'AV leaders', tone: '' }]
				: []),
			...[...jobs.values()].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
		].map((c) => ({ ...c, count: filterPeople(here, c.id, '').length }));
	});
	const shown = $derived(filterPeople(here, filter, query));
	const teamChips = $derived(
		TEAMS.map((t) => ({ id: t, count: inTeam(data.people, t).length })).filter((c) => c.count)
	);
	// One group per team that has anyone shown; the team's leads first, then by name.
	const groups = $derived(
		sort === 'name'
			? shown.length
				? [
						{
							id: 'all',
							title: 'A to Z',
							people: [...shown].sort((a, b) => a.name.localeCompare(b.name, 'en-US'))
						}
					]
				: []
			: TEAMS.filter((t) => team === 'all' || t === team)
					.map((t) => ({
						id: t as string,
						title: `${TEAM_LABELS[t]} team`,
						people: shown
							.filter((p) => p.teams.includes(t))
							.sort(
								(a, b) =>
									Number(b.leads.includes(t)) - Number(a.leads.includes(t)) ||
									a.name.localeCompare(b.name, 'en-US')
							)
					}))
					.filter((g) => g.people.length)
	);
	// Staff hold no jobs and are not coordinators, so a job or Coordinators filter hides them;
	// the name box finds them by name or job title.
	const staffShown = $derived(
		filter === 'all' && team === 'all' ? filterStaff(data.staff ?? [], query) : []
	);

	const who = $derived(faceKey(page.url.searchParams.get('who') ?? ''));
	const selected = $derived(data.people.find((p) => faceKey(p.rota) === who) ?? null);
	// Kept while the panel slides away.
	let last = $state<DirectoryPerson | null>(null);
	$effect(() => {
		if (selected) last = selected;
	});
	const panel = $derived(selected ?? last);

	// A card holds three pills at most, so every card keeps one line of them: three jobs, or two
	// and "+n". The profile has them all.
	const MAX_PILLS = 3;
	const namedJobs = (p: DirectoryPerson) => (p.jobs.length > MAX_PILLS ? MAX_PILLS - 1 : MAX_PILLS);
	const levelWord = (j: DirectoryPerson['jobs'][number]) =>
		j.level === 'trained' ? 'trained' : 'training';

	const hrefFor = (p: DirectoryPerson) => `/my/team?who=${encodeURIComponent(p.rota)}`;
	// SvelteKit 3: `reset: false` replaces noScroll and keepFocus. Opening adds a history
	// entry so the browser's Back button closes the profile; closing replaces it, so
	// Back never reopens it.
	const stay = { reset: false };
	function withWho(name: string | null) {
		const url = new URL(page.url.href);
		if (name === null) url.searchParams.delete('who');
		else url.searchParams.set('who', name);
		return url.pathname + url.search;
	}
	function openPerson(e: MouseEvent, p: DirectoryPerson) {
		if (e.metaKey || e.ctrlKey || e.shiftKey) return;
		e.preventDefault();
		void goto(withWho(p.rota), stay);
	}
	function setOpen(open: boolean) {
		if (!open && who) void goto(withWho(null), { ...stay, replaceState: true });
	}
	// The card's menu (DESIGN.md "Context menus"): only what the profile already offers. Contact
	// items exist only where the person shares that detail, so nothing here can be refused.
	const personMenu = (p: DirectoryPerson) =>
		linkMenu(
			p.name,
			hrefFor(p),
			[
				!!p.email && { label: 'Email', icon: 'mail' as const, href: `mailto:${p.email}` },
				!!p.phone && { label: 'Call', href: telHref(p.phone) },
				!!p.email && {
					label: 'Copy email address',
					onselect: () => copyText(p.email, 'Email address copied.')
				}
			],
			[
				p.you && { label: 'Edit my profile', icon: 'edit' as const, href: '/my/details#profile' },
				data.peopleLink &&
					!p.you && {
						label: 'Roster details',
						icon: 'user' as const,
						href: `/admin/people/${encodeURIComponent(p.rota)}`
					}
			]
		);
</script>

<div class="page-wrap page-col">
	<PageHeader
		title="Team directory"
		lede="Who is who, and what everyone does. Contact details show only where someone chose to share them."
		status="{data.people.length} {data.people.length === 1 ? 'person' : 'people'}"
	/>

	{#if data.mineEmpty}
		<div class="prompt" data-tour="my-profile-prompt" transition:rise>
			<span class="prompt-ic" aria-hidden="true"><Icon name="user" size={18} /></span>
			<p>
				<strong>Your card is only your initial so far.</strong>
				<span class="extra">A picture or a line about you helps new people know who is who.</span>
			</p>
			<Button href="/my/details#profile" variant="secondary" size="sm">Set up my profile</Button>
		</div>
	{/if}

	<div class="tools">
		<FilterBar
			label="Find someone on the team"
			qTour="directory-find"
			searchLabel="Find by name"
			placeholder="Find by name"
			bind:q={query}
		/>
		<ChipRow label="Team">
			<Chip label="All teams" selected={team === 'all'} onclick={() => view('team', 'all')} />
			{#each teamChips as c (c.id)}
				<Chip
					label={TEAM_LABELS[c.id]}
					count={c.count}
					selected={team === c.id}
					onclick={() => view('team', c.id)}
				/>
			{/each}
		</ChipRow>
		<ChipRow label="Show" tour="directory-filters">
			{#each chips as c (c.id)}
				<Chip
					label={c.label}
					count={c.count}
					selected={filter === c.id}
					icon={c.id in JOB_ICONS ? JOB_ICONS[c.id as keyof typeof JOB_ICONS] : undefined}
					tone={c.tone || 'acc'}
					onclick={() => view('job', c.id)}
				/>
			{/each}
		</ChipRow>
		<ChipRow label="Sort">
			<Chip label="By team" selected={sort === 'team'} onclick={() => view('sort', 'team')} />
			<Chip label="Name A to Z" selected={sort === 'name'} onclick={() => view('sort', 'name')} />
		</ChipRow>
	</div>

	<p class="visually-hidden" role="status">
		{shown.length}
		{shown.length === 1 ? 'person' : 'people'} shown
	</p>

	{#if groups.length}
		{#each groups as g, gi (g.id)}
			<section class="team" aria-labelledby="team-{g.id}">
				<SectionHeader title={g.title} id="team-{g.id}" count={g.people.length} />
				<ul
					class="people"
					aria-labelledby="team-{g.id}"
					data-tour={gi === 0 ? 'person-card' : undefined}
				>
					{#each g.people as p (p.rota)}
						<li>
							<a
								class="person"
								href={hrefFor(p)}
								aria-current={selected?.rota === p.rota ? 'true' : undefined}
								onclick={(e) => openPerson(e, p)}
								use:contextMenu={{ items: () => personMenu(p), links: true }}
							>
								<Avatar name={p.name} face={faceFor(p.rota)} size={40} />
								<span class="names">
									<span class="name">
										<span class="nm">{p.name}</span>
										{#if p.you}<span class="you">You</span>{/if}
									</span>
									{#if p.tags.length || p.does}
										<span class="sub">
											{#if p.tags.length}<span class="tag">{p.tags.join(', ')}</span>{/if}
											{#if p.tags.length && p.does}<span aria-hidden="true"> · </span>{/if}
											{p.does}
										</span>
									{:else if !p.jobs.length}
										<span class="sub">No jobs yet</span>
									{/if}
								</span>
								<span class="short"><JobChips jobs={p.jobs} compact /></span>
								{#if p.jobs.length}
									<span class="jchips">
										{#each p.jobs.slice(0, namedJobs(p)) as j (j.job)}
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
										{#if p.jobs.length > namedJobs(p)}
											<span class="jchip more">
												+{p.jobs.length - namedJobs(p)}<span class="visually-hidden">
													more: {p.jobs
														.slice(namedJobs(p))
														.map((j) => j.label)
														.join(', ')}
												</span>
											</span>
										{/if}
									</span>
								{/if}
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{/each}
	{:else if staffShown.length}
		<!-- Only staff match the name box: no empty state above them. -->
	{:else if data.people.length}
		<EmptyState
			title="Nobody matches that"
			icon="search"
			kind="filtered"
			onclear={() => {
				void goto(page.url.pathname, { reset: false, replaceState: true });
				query = '';
			}}
		>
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
	{#snippet footer()}
		{#if panel?.you}
			<Button href="/my/details#profile" icon="edit">Edit my profile</Button>
		{/if}
	{/snippet}
</Sheet>

<style>
	.team {
		display: grid;
		gap: var(--s-3);
	}
	.team + .team {
		margin-top: var(--s-4);
	}
	.tools {
		display: grid;
		gap: var(--s-3);
	}
	/* One quiet line: an icon, the sentence and the button, never a tinted block. */
	.prompt {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring);
	}
	.prompt-ic {
		display: grid;
		place-items: center;
		flex: none;
		width: var(--s-8);
		height: var(--s-8);
		border-radius: var(--r-pill);
		background: var(--accbg);
		color: var(--acc);
	}
	.prompt p {
		flex: 1 1 0;
		min-width: 0;
		margin: 0;
	}
	.prompt .extra {
		color: var(--ink2);
	}
	@media (max-width: 639.98px) {
		.prompt .extra,
		.prompt-ic {
			display: none;
		}
	}

	/* A phone: one list, a row a person. */
	.people {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring);
		overflow: clip;
	}
	.people li + li {
		border-top: 1px solid var(--ln);
	}
	.person {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: var(--s-1) var(--s-3);
		min-height: var(--row-phone);
		padding: var(--s-2h) var(--s-4);
		color: inherit;
		text-decoration: none;
	}
	.person:hover {
		background: var(--sf2);
	}
	.person[aria-current] {
		background: var(--accbg);
	}
	.names {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.name {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
	}
	.nm {
		font-weight: var(--w-semi);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.you {
		flex: none;
		padding: 0 var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-body);
	}
	.sub {
		color: var(--ink3);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.tag {
		color: var(--ink2);
		font-weight: var(--w-medium);
	}
	/* A phone: the short job pills sit under the name, so a long name is never cut for them. */
	.short {
		grid-column: 2;
	}
	.short :global(ul) {
		justify-content: flex-start;
	}
	.person > :global(.av) {
		grid-row: 1 / span 2;
		align-self: start;
	}
	.short:empty {
		display: none;
	}
	.jchips {
		display: none;
		flex-wrap: wrap;
		gap: var(--s-1h);
	}
	.jchip {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		min-height: var(--s-6);
		padding: 0 var(--s-2h);
		border: var(--ring-w-1h) solid transparent;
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
		border: var(--ring-w-1h) dashed var(--c);
	}
	.jchip.more {
		background: var(--sf2);
		color: var(--ink2);
	}

	/* From 640px: cards that fill the width, the jobs named in full under the person. */
	@media (min-width: 640px) {
		.people {
			grid-template-columns: repeat(auto-fill, minmax(20rem, 1fr));
			gap: var(--s-3);
			border-radius: 0;
			background: none;
			box-shadow: none;
			overflow: visible;
		}
		.people li + li {
			border-top: 0;
		}
		.people li {
			display: grid;
		}
		.person {
			grid-template-columns: auto minmax(0, 1fr);
			align-content: start;
			gap: var(--s-3);
			padding: var(--s-4);
			min-height: 0;
		}
		.person > :global(.av) {
			grid-row: auto;
			align-self: center;
			border-radius: var(--r-lg);
			background: var(--sf);
			box-shadow: var(--ring);
			transition:
				transform var(--dur-2) var(--ease-out),
				box-shadow var(--dur-2) var(--ease-out),
				background-color var(--dur-1) var(--ease-out);
		}
		.person:hover {
			background: var(--sf);
			box-shadow: var(--e-1);
			transform: translateY(var(--lift));
		}
		.person[aria-current] {
			background: var(--sf);
			box-shadow: var(--ring-acc);
		}
		.short {
			display: none;
		}
		.jchips {
			display: flex;
			grid-column: 1 / -1;
		}
	}
	/* Wide: the name box and the chips share one line. */
	@media (min-width: 1024px) {
		.tools {
			grid-template-columns: minmax(12rem, 16rem) minmax(0, 1fr);
			align-items: center;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.person:hover {
			transform: none;
		}
	}
</style>
