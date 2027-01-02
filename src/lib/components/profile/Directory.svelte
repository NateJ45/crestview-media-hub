<script lang="ts">
	// Team directory (DESIGN.md "Team directory and profiles"): ONE list, a row a person (nobody
	// twice), then Church staff. From 720px a row is a table line (person, teams, every job, and
	// from 1024px email and call where they share them) under one quiet column header, which is also
	// the key to the job labels (filled is trained, dashed is learning); below it the phone list, with
	// the jobs in words. Whoever leads a team has it beside their name. A name box with Team, Job and Status is the whole filter (a phone has them
	// behind one "Filter" button); a picked team shows its card (TeamCard) over its people. "Add
	// person" lists the ways of adding this viewer already has. One person's profile opens in a sheet or side panel. The team
	// (?team=) and the open person (?who=) are in the address, read here and never by the server.
	// Leaders' views (step 11): a picked team the viewer leads (or, for the pastor, may read) has Tabs
	// "Team | Scheduling" (?view=roster), the AV and Creative lists that were /admin/people and
	// /admin/creative/people. Worship's "Team | Band | Choir" are the same shape (`bandPeople` and
	// `choir`). A viewer without the directory sees only those views.
	import { onMount, untrack } from 'svelte';
	import { catalog } from '#lib/catalog.js';
	import { usePageKeys } from '#lib/page-keys.svelte.js';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import { faceFor } from '#lib/components/ui/face-for.js';
	import { contextMenu, copyText, linkMenu } from '#lib/components/ui/context-menu.svelte.js';
	import CreativeDesk from './CreativeDesk.svelte';
	import RosterDesk from './RosterDesk.svelte';
	import { latest } from './latest.svelte.js';
	import ProfilePanel from './ProfilePanel.svelte';
	import StaffList from './StaffList.svelte';
	import JobPanel from './JobPanel.svelte';
	import TeamCard from './TeamCard.svelte';
	import { filterStaff, type StaffMember } from '#lib/church-staff.js';
	import {
		Avatar,
		Badge,
		Button,
		EmptyState,
		FilterBar,
		Menu,
		ViewMenu,
		IconButton,
		PageHeader,
		Sheet,
		LoadProblem,
		Skeleton,
		Tabs
	} from '#lib/components/ui/index.js';
	import type { CreativeDesk as CreativeData } from '#lib/server/creative-people-route.js';
	import type { EnquiryPrefill } from '#lib/server/enquiries.js';
	import type { RosterDesk as RosterData } from '#lib/server/roster-route.js';
	import type { BandPeopleDesk as BandData } from '#lib/server/band-people-route.js';
	import type { ChoirDesk as ChoirData } from '#lib/server/choir-route.js';
	import BandPeopleDesk from '#lib/components/worship/BandPeopleDesk.svelte';
	import ChoirDesk from '#lib/components/worship/ChoirDesk.svelte';
	import { copyJoinLink } from '#lib/components/admin/JoinLink.svelte';
	import { plural } from '#lib/format.js';
	import { rise } from '#lib/motion.js';
	import {
		filterPeople,
		jobLine,
		needsJobs,
		sortPeople,
		PEOPLE_STATUS,
		type PeopleStatus
	} from '#lib/people-list.js';
	import { faceKey, telHref, type DirectoryPerson, type PeopleTeam } from '#lib/profiles.js';
	import { reloadPage } from '#lib/reload.js';
	import { viewParam } from '#lib/view-param.js';
	import { TEAM_LABELS, type TeamId } from '#lib/teams.js';
	import { toast } from '#lib/toast.svelte.js';
	import { leadNames, mayDo, mayWrite, namesInWords, teamInWords } from '#lib/who-can.js';
	import { writeToLeads } from '#lib/write-leads.svelte.js';

	let {
		data
	}: {
		data: {
			people: DirectoryPerson[];
			/** The teams this viewer may look at, with what they may change on each. */
			teams?: PeopleTeam[];
			/** The published Church staff list (docs/REFERENCE.md "Profiles and team directory"), or []. */
			staff?: StaffMember[];
			mineEmpty: boolean;
			moderate: boolean;
			peopleLink: boolean;
			/** The teams whose jobs this viewer may mark someone for (person-edit.ts). */
			manages?: string[];
			/** False for a leader who may read the views below but not the directory (the pastor). */
			directory?: boolean;
			/** AV's Scheduling view (rota.read), streamed; absent for anyone without it. */
			roster?: Promise<RosterData | null>;
			/** Creative's (a lead of Creative, an admin or the pastor), streamed; absent otherwise. */
			creative?: Promise<CreativeData | null>;
			/** Worship's Band and Choir views (band.people, choir.manage): present only for those who may. */
			bandPeople?: Promise<BandData | null>;
			choir?: Promise<ChoirData | null>;
			/** A sign-up's answers ("Add to the team" there, `?from=`): the add form starts with them. */
			signup?: EnquiryPrefill | null;
		};
	} = $props();

	let query = $state('');

	const directory = $derived(data.directory !== false);
	// Who the plain list holds. A leader's data also has whoever is not on the schedule (`off`), found by
	// name, by that status, or from the line under the list.
	const listed = $derived(data.people.filter((p) => !p.off));
	const offCount = $derived(data.people.length - listed.length);
	// A team with nobody on it is offered only to whoever can add its first person.
	const teams = $derived(
		(data.teams ?? []).filter((t) => t.add || data.people.some((p) => p.teams.includes(t.id)))
	);
	// The views a team has beyond its card: the leaders' ones, by team, only where this viewer has them.
	const desks = $derived<Record<string, string[]>>({
		...(data.roster ? { av: ['roster'] } : {}),
		...(data.creative ? { creative: ['roster'] } : {}),
		...(data.bandPeople || data.choir
			? { worship: [...(data.bandPeople ? ['band'] : []), ...(data.choir ? ['choir'] : [])] }
			: {})
	});
	// Without the directory the teams offered are the ones with a view; with it, the directory's.
	const teamIds = $derived(directory ? teams.map((t) => t.id as string) : Object.keys(desks));
	const picked = $derived(
		viewParam(page.url, 'team', teamIds, directory ? '' : (teamIds[0] ?? ''))
	);
	const team = $derived(directory ? (teams.find((t) => t.id === picked) ?? null) : null);
	/** How many the header counts: everyone, or the picked team. */
	const onTeam = $derived(picked ? filterPeople(data.people, picked, '').length : listed.length);
	const options = $derived(
		directory
			? [
					{ value: '', label: 'Everyone', count: listed.length },
					...teams.map((t) => ({
						value: t.id,
						label: `${TEAM_LABELS[t.id] ?? t.id} team`,
						count: filterPeople(data.people, t.id, '').length
					}))
				]
			: teamIds.map((id) => ({ value: id, label: `${TEAM_LABELS[id as TeamId] ?? id} team` }))
	);
	function pickTeam(id: string) {
		const url = new URL(page.url.href);
		if (id) url.searchParams.set('team', id);
		else url.searchParams.delete('team');
		// Another team starts on its own card; a view, a sheet or a prefill belonged to the last one.
		for (const k of ['view', 'add', 'from', 'job', 'status', 'open', 'newjob'])
			url.searchParams.delete(k);
		void goto(url.pathname + url.search, { reset: false, replaceState: true });
	}

	// ----- The leaders' views, as Tabs on a picked team -----
	const VIEW_WORDS: Record<string, string> = {
		team: 'Team',
		roster: 'Scheduling',
		band: 'Band',
		choir: 'Choir'
	};
	const views = $derived([...(directory ? ['team'] : []), ...(desks[picked] ?? [])]);
	const view = $derived(viewParam(page.url, 'view', views, views[0] ?? 'team'));
	const viewHref = (v: string) =>
		`/my/team/people?team=${picked}${v === 'team' ? '' : `&view=${v}`}`;
	const tabs = $derived(views.map((v) => ({ href: viewHref(v), label: VIEW_WORDS[v] ?? v })));
	const tableWords = (all: RosterData['people']) =>
		`${plural(all.length, 'person', 'people')}, ${all.filter((p) => p.status === 'On rota').length} on the schedule`;
	// The last answer of each streamed read: a save reloads the page and the rows stay until the new ones arrive.
	let retrying = $state(false);
	async function retry() {
		retrying = true;
		await reloadPage().catch(() => {});
		retrying = false;
	}
	const rosterNow = latest<RosterData>(() => data.roster);
	const creativeNow = latest<CreativeData>(() => data.creative);
	const bandNow = latest<BandData>(() => data.bandPeople);
	const choirNow = latest<ChoirData>(() => data.choir);

	// ----- Job and status (2026-12-19): picked in the page from the jobs it already shows -----
	// The jobs somebody on the picked team has; with a team picked, only that team's own jobs.
	const jobOptions = $derived.by(() => {
		const held = new Map(
			filterPeople(data.people, team?.id ?? null, '')
				.flatMap((p) => p.jobs)
				.map((j) => [j.job as string, j.label])
		);
		return catalog()
			.jobs.filter((j) => held.has(j.key) && (!team || j.team === team.id))
			.map((j) => ({ value: j.key, label: held.get(j.key) ?? j.name }));
	});
	const job = $derived(
		viewParam(
			page.url,
			'job',
			jobOptions.map((o) => o.value),
			''
		)
	);
	// "No jobs yet" cannot be true of a picked job, so it is not offered beside one.
	const statusOptions = $derived(
		Object.entries(PEOPLE_STATUS)
			.map(([value, label]) => ({ value, label: label as string }))
			.filter(
				(o) => (!job || o.value !== 'none') && (o.value !== 'off' || (offCount && !team && !job))
			)
	);
	const status = $derived(
		viewParam(
			page.url,
			'status',
			statusOptions.map((o) => o.value),
			''
		) as PeopleStatus | ''
	);
	function pick(key: 'job' | 'status', value: string) {
		const url = new URL(page.url.href);
		if (value) url.searchParams.set(key, value);
		else url.searchParams.delete(key);
		void goto(url.pathname + url.search, { reset: false, replaceState: true });
	}
	const filters = $derived([
		...(options.length > 1
			? [
					{
						key: 'team',
						label: 'Team',
						any: 'Everyone',
						value: picked,
						options: options.filter((o) => o.value),
						onpick: pickTeam
					}
				]
			: []),
		...(jobOptions.length
			? [
					{
						key: 'job',
						label: 'Job',
						any: 'Any job',
						value: job,
						options: jobOptions,
						onpick: (v: string) => pick('job', v)
					},
					{
						key: 'status',
						label: 'Status',
						any: 'Any status',
						value: status,
						options: statusOptions,
						onpick: (v: string) => pick('status', v)
					}
				]
			: [])
	]);
	function clearAll() {
		query = '';
		pickTeam('');
	}

	// ----- Add person (2026-12-19) -----
	// The ways of adding someone this viewer already has, one line each; each opens the form that
	// team always had, with its own check. Only the choir's sends anything, and its line says so.
	let addTeam = $state<PeopleTeam | null>(null);
	let adding = $state(false);
	// AV's is a whole new person with their jobs (AddPerson).
	let addingAv = $state(false);
	// A sign-up fills either form in.
	let signUp = $state.raw<EnquiryPrefill | null>(null);
	// Both sheets' code comes after the page, and only to somebody who may use them.
	let ForAv = $state.raw<typeof import('./AddPerson.svelte').default | null>(null);
	let ForTeam = $state.raw<typeof import('./AddToTeam.svelte').default | null>(null);
	async function addSheets() {
		if (mayAddAv) ForAv ??= (await import('./AddPerson.svelte')).default;
		if (teams.some((t) => t.add)) ForTeam ??= (await import('./AddToTeam.svelte')).default;
	}
	onMount(() => void addSheets().catch(() => {}));
	// Pressed before it was here, it opens as it lands.
	const opening = () =>
		addSheets().catch(() => {
			adding = addingAv = false;
			toast.show({ message: 'This did not open. Check your connection.', tone: 'error' });
		});
	function openAdd(t: PeopleTeam, from: EnquiryPrefill | null = null) {
		signUp = from;
		if (t.addPerson) addingAv = true;
		else {
			addTeam = t;
			adding = true;
		}
		void opening();
	}
	// Shut without adding: the link that opened it goes from the address, so a reload does not ask again.
	function shutAdd(open: boolean) {
		adding = addingAv = false;
		if (!open && asked) void goto(withWho(null), { ...stay, replaceState: true });
	}
	// A link (?add=1: search's "Add a person") and "Add to the team" on a sign-up (?from=<number>) open
	// it, once. On the Creative schedule, the band and the choir the same link opens their own form.
	const mayAddAv = $derived(teams.some((t) => t.addPerson));
	const asked = $derived(
		team?.addPerson || team?.add
			? (data.signup?.id ??
					(page.url.searchParams.get('add') === '1' && (team.addPerson || view === 'team')
						? 'new'
						: ''))
			: ''
	);
	$effect(() => {
		if (asked) untrack(() => team && openAdd(team, data.signup));
	});
	const known = $derived(
		data.people.filter((p) => !p.offRoster).map((p) => ({ rota: p.rota, name: p.name }))
	);
	type AddItem = { team: string; label: string; href?: string; onselect?: () => void };
	const addAll = $derived<AddItem[]>([
		...teams.flatMap((t): AddItem[] => {
			const label = `${TEAM_LABELS[t.id] ?? t.id} team`;
			return t.add || t.addPerson ? [{ team: t.id, label, onselect: () => openAdd(t) }] : [];
		}),
		...(data.bandPeople
			? [{ team: 'worship', label: 'Band', href: '/my/team/people?team=worship&view=band&add=1' }]
			: []),
		...(data.choir
			? [
					{
						team: 'worship',
						label: 'Choir list (they get a welcome email)',
						href: '/my/team/people?team=worship&view=choir&add=1'
					}
				]
			: [])
	]);
	// With a team picked, "Add person" adds to that team.
	const addItems = $derived(addAll.filter((i) => !picked || i.team === picked));
	// The teams that are somebody else's to add to, each with its leaders' names and a note to them
	// ("Who can"), so "Add person" never leaves a team out without a word. Three names or more would
	// wrap the line, and the note itself says them all.
	const askItems = $derived(
		teams
			.filter(
				(t) =>
					!mayDo(page.data.myRoles, 'people', t.id) && mayWrite(t.id, 'people', page.data.whoLeads)
			)
			.map((t) => ({ t, names: leadNames(t.id, 'people', page.data.whoLeads) }))
			.filter(({ names }) => names.length)
			.map(({ t, names }) => ({
				label: `${teamInWords(t.id)}: ask ${names.length > 2 ? 'its leaders' : namesInWords(names)}`,
				onselect: () => writeToLeads({ can: 'people', team: t.id })
			}))
	);

	// One button, always in the header (by the thumb on a phone), on the list, on a team and on each
	// of a team's own lists. The Creative schedule, the band and the choir each add with their own
	// sheet, which this opens (`deskAdd`).
	const avTable = $derived(view === 'roster' && picked === 'av');
	let deskAdd = $state(false);
	const ownList = $derived(
		view === 'roster' && picked === 'creative'
			? creativeNow.value && {
					count: creativeNow.value.people.length,
					add: creativeNow.value.canRoster
				}
			: view === 'band' && picked === 'worship'
				? bandNow.value && { count: bandNow.value.members.length, add: true }
				: view === 'choir' && picked === 'worship'
					? choirNow.value && { count: choirNow.value.members.length, add: true }
					: null
	);
	const mayAdd = $derived(addItems.length > 0 && (avTable || (directory && view === 'team')));
	// One team to add to: its form is one press away, and names who to ask about the others.
	const addOne = $derived(addItems.length === 1 ? addItems[0] : null);
	const addMenuItems = $derived([...addItems, ...(picked ? [] : askItems)]);
	// Whoever keeps one team's jobs adds one from the list of everybody, one press from its box. On the
	// team itself the card has the button already.
	const jobTeams = $derived(teams.filter((t) => t.each !== null && data.manages?.includes(t.id)));
	const newJob = $derived(
		directory && view === 'team' && !picked && jobTeams.length === 1
			? { label: 'Add a job', href: `/my/team/people?team=${jobTeams[0].id}&newjob=1` }
			: null
	);

	const shown = $derived(
		sortPeople(filterPeople(data.people, team?.id ?? null, query, job, status), team?.id)
	);
	// Staff hold no jobs and are on no team, so a picked team, job or status hides them; the
	// name box finds them by name or job title.
	const staffShown = $derived(!team && !job && !status ? filterStaff(data.staff ?? [], query) : []);

	const who = $derived(faceKey(page.url.searchParams.get('who') ?? ''));
	const selected = $derived(data.people.find((p) => faceKey(p.rota) === who) ?? null);
	// Kept while the panel slides away.
	let last = $state<DirectoryPerson | null>(null);
	$effect(() => {
		if (selected) last = selected;
	});
	const panel = $derived(selected ?? last);

	const levelWord = (j: DirectoryPerson['jobs'][number]) =>
		j.level === 'trained' ? 'trained' : 'learning';
	// Who leads stands beside the name; any other tag ("Editor") and their own words go under it.
	const leadTag = (t: string) => t.endsWith(' leader');
	const under = (p: DirectoryPerson) =>
		[...p.tags.filter((t) => !leadTag(t)), p.does].filter(Boolean).join(' · ');
	// A phone row has no columns: the jobs in words, else the team, and what is still missing.
	const phoneLine = (p: DirectoryPerson) =>
		jobLine(p.jobs) || [teamWords(p), needsJobs(p) && 'no jobs yet'].filter(Boolean).join(' · ');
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
	// Keeps the team in the address while the profile opens and closes.
	function withWho(name: string | null) {
		const url = new URL(page.url.href);
		for (const k of ['open', 'add', 'from', 'newjob']) url.searchParams.delete(k);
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
	// A job's own panel (JobPanel), for a leader of its team. One panel at a time: a person's name in
	// it opens theirs in its place, and Back returns to the job.
	const openJob = $derived.by(() => {
		const key = page.url.searchParams.get('open') ?? '';
		const job = catalog().jobs.find((j) => j.key === key && !j.retired);
		return job && !selected && data.manages?.includes(job.team) ? key : null;
	});
	function withJob(key: string | null) {
		const url = new URL(page.url.href);
		for (const k of ['who', 'newjob']) url.searchParams.delete(k);
		if (key === null) url.searchParams.delete('open');
		else url.searchParams.set('open', key);
		return url.pathname + url.search;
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
					!p.you &&
					!p.offRoster && {
						label: 'Full profile',
						icon: 'user' as const,
						href: `/admin/people/${encodeURIComponent(p.rota)}`
					}
			]
		);

	let tools = $state<HTMLElement>();
	usePageKeys(() =>
		view === 'team'
			? [
					{
						key: 'f',
						label: 'Find someone by name',
						run: () => tools?.querySelector<HTMLInputElement>('input[type="search"]')?.focus()
					}
				]
			: []
	);
</script>

<div class="page-wrap page-col">
	<PageHeader
		title="People"
		lede={view === 'team' && hasContact
			? 'Contact details show only where someone chose to share them.'
			: undefined}
		status={view === 'team'
			? plural(onTeam, 'person', 'people')
			: avTable && rosterNow.value
				? tableWords(rosterNow.value.people)
				: ownList
					? plural(ownList.count, 'person', 'people')
					: undefined}
		primary={mayAdd && addOne
			? { label: 'Add person', icon: 'plus', href: addOne.href, onclick: addOne.onselect }
			: ownList?.add
				? { label: 'Add person', icon: 'plus', onclick: () => (deskAdd = true) }
				: undefined}
		actions={mayAdd && !addOne ? addMenu : avTable ? joinLink : newJob ? jobLink : undefined}
		phoneMenu={mayAdd && !addOne
			? [
					...addItems.map((i) => ({ ...i, label: `Add to: ${i.label}` })),
					...(picked ? [] : askItems)
				]
			: avTable
				? [{ label: 'Copy join link', onselect: copyJoinLink }]
				: newJob
					? [newJob]
					: undefined}
	/>
	{#snippet addMenu()}
		<Menu label="Add person" items={addMenuItems} />
	{/snippet}
	{#snippet jobLink()}
		<Button variant="quiet" icon="plus" href={newJob?.href}>Add a job</Button>
	{/snippet}
	{#snippet joinLink()}
		<Button type="button" variant="quiet" icon="link" onclick={copyJoinLink}>Copy join link</Button>
	{/snippet}

	<div class="tools" bind:this={tools} class:one={view !== 'team'}>
		{#if view === 'team'}
			<FilterBar
				label="Find someone on the team"
				qTour="directory-find"
				searchLabel="Find by name"
				placeholder="Find by name"
				bind:q={query}
				{filters}
				tour="directory-filters"
			/>
		{:else if options.length > 1}
			<div>
				<ViewMenu label="Team" {options} value={picked} onpick={pickTeam} />
			</div>
		{/if}
	</div>

	{#if tabs.length > 1}
		<Tabs
			items={tabs}
			current={viewHref(view)}
			label="{TEAM_LABELS[picked as TeamId] ?? picked} views"
			stay
		/>
	{/if}

	{#if view === 'roster' && picked === 'av'}
		{#if rosterNow.value}
			<RosterDesk desk={rosterNow.value} panelHref={directory ? withWho : undefined} />
		{:else if rosterNow.settled}
			<LoadProblem words="The list could not load." {retry} busy={retrying} />
		{:else}
			<Skeleton variant="rows" lines={6} delay={0} label="Loading the list" />
		{/if}
	{:else if view === 'roster' && picked === 'creative'}
		{#if creativeNow.value}
			<CreativeDesk desk={creativeNow.value} bind:adding={deskAdd} />
		{:else if creativeNow.settled}
			<LoadProblem words="The Creative team could not load." {retry} busy={retrying} />
		{:else}
			<Skeleton variant="rows" lines={6} delay={0} label="Loading the Creative team" />
		{/if}
	{:else if view === 'band' && picked === 'worship'}
		{#if bandNow.value}
			<BandPeopleDesk desk={bandNow.value} bind:adding={deskAdd} />
		{:else if bandNow.settled}
			<LoadProblem words="The band list could not load." {retry} busy={retrying} />
		{:else}
			<Skeleton variant="rows" lines={6} delay={0} label="Loading the band" />
		{/if}
	{:else if view === 'choir' && picked === 'worship'}
		{#if choirNow.value}
			<ChoirDesk desk={choirNow.value} form={page.form} bind:adding={deskAdd} />
		{:else if choirNow.settled}
			<LoadProblem words="The choir list could not load." {retry} busy={retrying} />
		{:else}
			<Skeleton variant="rows" lines={6} delay={0} label="Loading the choir" />
		{/if}
	{:else}
		{#if team}
			<div transition:rise>
				{#key team.id}
					<TeamCard
						{team}
						people={data.people.filter((p) => p.teams.includes(team.id))}
						marks={data.manages?.includes(team.id)}
						jobHref={withJob}
						personHref={withWho}
						naming={page.url.searchParams.get('newjob') === '1'}
						onnamed={() => void goto(withWho(null), { ...stay, replaceState: true })}
						onjob={(key) => void goto(withJob(key), stay)}
					/>
				{/key}
			</div>
		{/if}

		<p class="visually-hidden" role="status">
			{shown.length}
			{shown.length === 1 ? 'person' : 'people'} shown
		</p>

		{#if shown.length}
			<section class="team" class:with-contact={hasContact} aria-label="The team">
				<div class="head" aria-hidden="true">
					<span class="h-person">Name</span>
					<span>Teams</span>
					<span class="h-jobs">
						Jobs
						<span class="jchip key">Trained</span>
						<span class="jchip key learning">Learning</span>
					</span>
					<span class="h-contact">Contact</span>
				</div>
				<ul class="people" aria-label="Team members" data-tour="person-card">
					{#each shown as p (p.rota)}
						<li
							class="row"
							class:current={selected?.rota === p.rota}
							use:contextMenu={{ items: () => personMenu(p), links: hrefFor(p) }}
						>
							<!-- Off the Roster there is no picture: a shared name must not borrow someone else's. -->
							<Avatar name={p.name} face={p.offRoster ? null : faceFor(p.rota)} size={40} />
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
									{#each p.tags.filter(leadTag) as t (t)}<Badge tone="info">{t}</Badge>{/each}
								</span>
								{#if under(p)}<span class="sub">{under(p)}</span>{/if}
								{#if p.off}
									<span class="sub">Not on the schedule</span>
								{:else if needsJobs(p) && !under(p)}
									<span class="sub wide">No jobs yet</span>
								{/if}
								{#if phoneLine(p)}<span class="sub short">{phoneLine(p)}</span>{/if}
								{#if p.you && data.mineEmpty}
									<a class="mine" href="/my/details#profile" data-tour="my-profile-prompt">
										Add a picture and a line about you
									</a>
								{/if}
							</span>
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
										<Icon name={j.icon} size={14} stroke={2.2} />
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
				title={query.trim() || job || status ? 'Nobody matches that' : 'Nobody is on this team yet'}
				icon="search"
				kind="filtered"
				onclear={clearAll}
			>
				{query.trim() || job || status
					? 'Try another team or job, or clear the filters.'
					: 'Pick another team to see its people.'}
			</EmptyState>
		{:else}
			<EmptyState title="Nobody is listed yet" icon="team">
				People show here once somebody adds them.
			</EmptyState>
		{/if}

		{#if offCount && !team && !job && !status && !query.trim()}
			<p class="off">
				{offCount === 1 ? '1 person is' : `${offCount} people are`} on the list but not on the schedule.
				<Button type="button" variant="quiet" size="sm" onclick={() => pick('status', 'off')}>
					Show {offCount === 1 ? 'them' : 'them all'}
				</Button>
			</p>
		{/if}

		{#if staffShown.length}
			<div transition:rise>
				<StaffList staff={staffShown} />
			</div>
		{/if}
	{/if}
</div>

{#snippet elsewhere()}
	{#if addOne && askItems.length}
		<div class="elsewhere">
			<h3>Somebody for another team?</h3>
			<ul>
				{#each askItems as a (a.label)}
					<li>
						<Button type="button" variant="quiet" size="sm" icon="chat" onclick={a.onselect}>
							{a.label}
						</Button>
					</li>
				{/each}
			</ul>
		</div>
	{/if}
{/snippet}
{#if ForTeam}
	<ForTeam
		{elsewhere}
		team={addTeam}
		bind:open={() => adding, shutAdd}
		people={data.people}
		from={signUp}
		onopen={(rota) => void goto(withWho(rota), stay)}
	/>
{/if}
{#if ForAv && mayAddAv}
	<ForAv
		{elsewhere}
		bind:open={() => addingAv, shutAdd}
		{known}
		services={rosterNow.value?.choices.services}
		from={signUp}
		onopen={(rota) => {
			addingAv = false;
			void goto(withWho(rota), stay);
		}}
	/>
{/if}

<Sheet bind:open={() => !!selected, setOpen} title={panel?.name ?? 'Profile'} side="right">
	{#if panel}
		{#key panel.rota}
			<ProfilePanel
				person={panel}
				moderate={data.moderate}
				peopleLink={data.peopleLink}
				manages={data.manages}
			/>
		{/key}
	{/if}
	{#snippet footer()}
		{#if panel?.you}
			<Button href="/my/details#profile" icon="edit">Edit my profile</Button>
		{/if}
	{/snippet}
</Sheet>

{#if data.manages?.length}
	<JobPanel
		jobKey={openJob}
		personHref={withWho}
		onclose={() => {
			if (openJob) void goto(withJob(null), { ...stay, replaceState: true });
		}}
	/>
{/if}

<style>
	.tools {
		display: grid;
		gap: var(--s-3);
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
	/* Under the list: who is on it but not on the schedule, for a leader. */
	.elsewhere h3 {
		margin: 0 0 var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	/* The first letter lines up with the heading; the press area reaches past it. */
	.elsewhere ul {
		display: flex;
		flex-wrap: wrap;
		margin: 0 calc(var(--s-4) * -1);
		padding: 0;
		list-style: none;
	}
	.off {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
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
		align-self: start;
	}
	.names {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.name {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--s-2);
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
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		line-height: var(--lh-body);
	}
	.sub {
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	/* In your own row while it is only an initial: above the row's own press area. */
	.mine {
		position: relative;
		z-index: 1;
		justify-self: start;
		min-height: var(--s-6);
		font-size: var(--t-sm);
		line-height: var(--s-6);
	}
	.wide,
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
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		white-space: nowrap;
	}
	/* The key, beside the word Jobs: the same two shapes with no job's colour. */
	.key {
		--c: var(--ink2);
		--bg: var(--ln);
	}
	.jchip.learning {
		background: transparent;
		border: var(--ring-w-1h) dashed var(--c);
	}

	/* From 720px: a table line a person: the person, their teams and every job, under one header
	   row. Header and rows share one column template, so the columns line up. */
	@media (min-width: 720px) {
		.team {
			--dir-cols: minmax(13rem, 1.25fr) minmax(7rem, 0.7fr) minmax(0, 2.4fr);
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
		.h-jobs {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: var(--s-1h);
		}
		.row {
			grid-template-columns: var(--s-10) var(--dir-cols);
			gap: var(--s-4);
			min-height: var(--row-list);
			padding-block: var(--s-2);
		}
		.row > :global(.av) {
			align-self: center;
		}
		.short {
			display: none;
		}
		.wide {
			display: block;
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
		.tools.one {
			grid-template-columns: minmax(12rem, 16rem);
		}
		.team.with-contact {
			--dir-cols: minmax(13rem, 1.25fr) minmax(7rem, 0.7fr) minmax(0, 2.4fr)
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
