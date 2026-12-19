<script lang="ts">
	// Team directory (DESIGN.md "Team directory and profiles"): ONE list, a row a person (nobody
	// twice), then Church staff. From 720px a row is a table line (person, teams, every job, and
	// from 1024px email and call where they share them) under one quiet column header; below it
	// the phone list. Chips with counts filter by team, by job and for AV leaders, a name box finds
	// by name, and one person's profile opens in a sheet or side panel. The open person is in the
	// address (?who=), so search results and links can point at them.
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import { faceFor } from '#lib/components/ui/face-for.js';
	import { contextMenu, copyText, linkMenu } from '#lib/components/ui/context-menu.svelte.js';
	import JobChips from './JobChips.svelte';
	import ServicesTabs from '#lib/components/schedule/ServicesTabs.svelte';
	import ProfilePanel from './ProfilePanel.svelte';
	import StaffList from './StaffList.svelte';
	import { filterStaff, type StaffMember } from '#lib/church-staff.js';
	import {
		Avatar,
		Button,
		EmptyState,
		FilterBar,
		ViewMenu,
		IconButton,
		PageHeader,
		Sheet
	} from '#lib/components/ui/index.js';
	import { rise } from '#lib/motion.js';
	import {
		faceKey,
		DIRECTORY_SORTS,
		filterPeople,
		sortPeople,
		type DirectorySort,
		JOB_ICONS,
		telHref,
		type DirectoryFilter,
		type DirectoryPerson
	} from '#lib/profiles.js';
	import { viewParam } from '#lib/view-param.js';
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

	let filter = $state<DirectoryFilter>('all');
	// The sort only re-orders the list already loaded, so it lives in the address and never asks
	// the server (view-param.ts).
	const sort = $derived(viewParam(page.url, 'sort', DIRECTORY_SORTS, 'name'));
	function sortBy(value: DirectorySort) {
		const url = new URL(page.url.href);
		if (value === 'name') url.searchParams.delete('sort');
		else url.searchParams.set('sort', value);
		void goto(url.pathname + url.search, { reset: false, replaceState: true });
	}
	let query = $state('');

	const TEAMS: readonly TeamId[] = ['av', 'creative', 'worship', 'youth'];
	// Chips: Everyone, AV leaders, each team with anyone on it, then each job somebody has; each
	// with how many it would show.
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
			...TEAMS.filter((t) => data.people.some((p) => p.teams.includes(t))).map((t) => ({
				id: `team:${t}` as DirectoryFilter,
				label: `${TEAM_LABELS[t]} team`,
				tone: ''
			})),
			...[...jobs.values()].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
		].map((c) => ({ ...c, count: filterPeople(data.people, c.id, '').length }));
	});
	// Under a team chip that team's leads come first.
	const leadTeam = $derived(filter.startsWith('team:') ? (filter.slice(5) as TeamId) : null);
	const shown = $derived(sortPeople(filterPeople(data.people, filter, query), sort, leadTeam));
	// Staff hold no jobs and are on no team, so a team, job or AV leaders filter hides them; the
	// name box finds them by name or job title.
	const staffShown = $derived(filter === 'all' ? filterStaff(data.staff ?? [], query) : []);

	const who = $derived(faceKey(page.url.searchParams.get('who') ?? ''));
	const selected = $derived(data.people.find((p) => faceKey(p.rota) === who) ?? null);
	// Kept while the panel slides away.
	let last = $state<DirectoryPerson | null>(null);
	$effect(() => {
		if (selected) last = selected;
	});
	const panel = $derived(selected ?? last);

	const levelWord = (j: DirectoryPerson['jobs'][number]) =>
		j.level === 'trained' ? 'trained' : 'training';
	// The Contact column is drawn only while someone shares an address or number: an empty column
	// down every row says nothing.
	const hasContact = $derived(shown.some((p) => p.email || p.phone));
	const teamWords = (p: DirectoryPerson) => p.teams.map((t) => TEAM_LABELS[t]).join(', ');
	const firstName = (p: DirectoryPerson) => p.name.split(' ')[0];

	const hrefFor = (p: DirectoryPerson) => `/my/team/people?who=${encodeURIComponent(p.rota)}`;
	// SvelteKit 3: `reset: false` replaces noScroll and keepFocus. Opening adds a history
	// entry so the browser's Back button closes the profile; closing replaces it, so
	// Back never reopens it.
	const stay = { reset: false };
	// Keeps the sort in the address while the profile opens and closes.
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
	// The row's menu (DESIGN.md "Context menus"): only what the profile already offers. Contact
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
						label: 'Open in People',
						icon: 'user' as const,
						href: `/admin/people/${encodeURIComponent(p.rota)}`
					}
			]
		);
</script>

<div class="page-wrap page-col">
	<PageHeader
		title="People"
		lede={hasContact ? 'Contact details show only where someone chose to share them.' : undefined}
		status="{data.people.length} {data.people.length === 1 ? 'person' : 'people'}"
	>
		{#snippet tabs()}<ServicesTabs current="/my/team/people" />{/snippet}
	</PageHeader>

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
		<div class="picks" data-tour="directory-filters">
			<ViewMenu
				options={chips.map((c) => ({ value: c.id, label: c.label, count: c.count }))}
				value={filter}
				onpick={(v) => (filter = v as DirectoryFilter)}
			/>
			<ViewMenu
				label="Sort"
				options={[
					{ value: 'name', label: 'Name' },
					{ value: 'team', label: 'Team' }
				]}
				value={sort}
				onpick={(v) => sortBy(v as DirectorySort)}
			/>
		</div>
	</div>

	<p class="visually-hidden" role="status">
		{shown.length}
		{shown.length === 1 ? 'person' : 'people'} shown
	</p>

	{#if shown.length}
		<section class="team" class:with-contact={hasContact} aria-label="The team">
			<div class="head" aria-hidden="true">
				<span class="h-person">Name</span>
				<span>Teams</span>
				<span>Jobs</span>
				<span class="h-contact">Contact</span>
			</div>
			<ul class="people" aria-label="Team members" data-tour="person-card">
				{#each shown as p (p.rota)}
					<li
						class="row"
						class:current={selected?.rota === p.rota}
						use:contextMenu={{ items: () => personMenu(p), links: hrefFor(p) }}
					>
						<Avatar name={p.name} face={faceFor(p.rota)} size={40} />
						<span class="names">
							<span class="name">
								<a
									class="nm tap-hit"
									href={hrefFor(p)}
									aria-current={selected?.rota === p.rota ? 'true' : undefined}
									onclick={(e) => openPerson(e, p)}
								>
									{p.name}
								</a>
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
						<span class="teams">
							<span class="visually-hidden">Teams: </span>{teamWords(p)}
						</span>
						<span class="jchips">
							{#each p.jobs as j (j.job)}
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
						</span>
						<span class="contact">
							{#if p.email}
								<IconButton icon="mail" label="Email {firstName(p)}" href="mailto:{p.email}" />
							{/if}
							{#if p.phone}
								<IconButton icon="phone" label="Call {firstName(p)}" href={telHref(p.phone)} />
							{/if}
						</span>
					</li>
				{/each}
			</ul>
		</section>
	{:else if staffShown.length}
		<!-- Only staff match the name box: no empty state above them. -->
	{:else if data.people.length}
		<EmptyState
			title="Nobody matches that"
			icon="search"
			kind="filtered"
			onclear={() => {
				filter = 'all';
				query = '';
			}}
		>
			Try another team or job, or clear the name box.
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
	.picks {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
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

	/* A phone: one list, a row a person. The name is the link and its ::after covers the row, so
	   the whole row opens the profile while the contact buttons (from 1024px) stay their own. */
	.team {
		display: grid;
	}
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
	.row {
		position: relative;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: var(--s-1) var(--s-3);
		min-height: var(--row-phone);
		padding: var(--s-2h) var(--s-4);
		transition: background-color var(--dur-1) var(--ease-out);
	}
	.row:hover {
		background: var(--sf2);
	}
	.row.current {
		background: var(--accbg);
	}
	.row > :global(.av) {
		grid-row: 1 / span 2;
		align-self: start;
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
	/* The link's own box is 24px tall (WCAG 2.5.8 target size, as axe measures it); the
	   ::after below still makes the whole row the target. */
	.nm {
		display: block;
		min-height: var(--s-6);
		line-height: var(--s-6);
		color: inherit;
		font-weight: var(--w-regular);
		text-decoration: none;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.nm::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	.nm:focus-visible {
		outline: none;
	}
	.nm:focus-visible::after {
		box-shadow: var(--ring-acc);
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
	.short:empty {
		display: none;
	}
	.head,
	.teams,
	.jchips,
	.contact {
		display: none;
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

	/* From 720px: a table line a person: the person, their teams and every job, under one header
	   row. Header and rows share one column template, so the columns line up. */
	@media (min-width: 720px) {
		.team {
			--dir-cols: minmax(11rem, 1fr) minmax(7rem, 0.7fr) minmax(0, 2.4fr);
			border-radius: var(--r-lg);
			background: var(--sf);
			box-shadow: var(--ring);
			overflow: clip;
		}
		.people {
			border-radius: 0;
			box-shadow: none;
		}
		.head {
			display: grid;
			grid-template-columns: var(--s-10) var(--dir-cols);
			align-items: center;
			gap: var(--s-4);
			min-height: var(--btn-h);
			padding: 0 var(--s-4);
			border-bottom: 1px solid var(--ln);
			background: var(--sf2);
			color: var(--ink2);
			font-size: var(--t-sm);
			font-weight: var(--w-semi);
		}
		.h-person {
			grid-column: 1 / span 2;
		}
		.h-contact {
			display: none;
		}
		.row {
			grid-template-columns: var(--s-10) var(--dir-cols);
			gap: var(--s-4);
			min-height: var(--row-list);
			padding-block: var(--s-2);
		}
		.row > :global(.av) {
			grid-row: auto;
			align-self: center;
		}
		.short {
			display: none;
		}
		.teams {
			display: block;
			min-width: 0;
			color: var(--ink2);
			font-size: var(--t-sm);
			overflow-wrap: anywhere;
		}
		.jchips {
			display: flex;
			flex-wrap: wrap;
			gap: var(--s-1h);
			min-width: 0;
		}
	}
	/* From 1024px: email and call at the row's end, where the person shares them. */
	@media (min-width: 1024px) {
		.tools {
			grid-template-columns: minmax(12rem, 16rem) minmax(0, 1fr);
			align-items: center;
		}
		.team.with-contact {
			--dir-cols: minmax(11rem, 1fr) minmax(7rem, 0.7fr) minmax(0, 2.4fr)
				calc(var(--icon-btn) * 2 + var(--s-1));
		}
		.with-contact .h-contact {
			display: block;
		}
		.with-contact .contact {
			position: relative;
			z-index: 1;
			display: flex;
			justify-content: flex-end;
			gap: var(--s-1);
		}
	}
</style>
