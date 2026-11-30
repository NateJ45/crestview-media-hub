<script lang="ts">
	// Team directory: one compact row per person filling the width, filter chips by job and for
	// coordinators, a name box, and one person's profile in a sheet or side panel. The open
	// person is in the address (?who=), so search results and links can point at them.
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import { faceFor } from '#lib/components/ui/face-for.js';
	import JobChips from './JobChips.svelte';
	import ProfilePanel from './ProfilePanel.svelte';
	import {
		Avatar,
		Badge,
		Button,
		EmptyState,
		FilterBar,
		PageHeader,
		Sheet
	} from '#lib/components/ui/index.js';
	import { listFlip, rise } from '#lib/motion.js';
	import {
		faceKey,
		filterPeople,
		JOB_ICONS,
		type DirectoryFilter,
		type DirectoryPerson
	} from '#lib/profiles.js';

	let {
		data
	}: {
		data: {
			people: DirectoryPerson[];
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
				? [{ id: 'coordinators' as DirectoryFilter, label: 'Coordinators', tone: '' }]
				: []),
			...[...jobs.values()].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
		];
	});
	const shown = $derived(filterPeople(data.people, filter, query));

	const who = $derived(faceKey(page.url.searchParams.get('who') ?? ''));
	const selected = $derived(data.people.find((p) => faceKey(p.rota) === who) ?? null);
	// Kept while the panel slides away.
	let last = $state<DirectoryPerson | null>(null);
	$effect(() => {
		if (selected) last = selected;
	});
	const panel = $derived(selected ?? last);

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

	{#if shown.length}
		<ul class="rows">
			{#each shown as p, n (p.rota)}
				<li
					data-tour={n === 0 ? 'person-card' : undefined}
					animate:listFlip
					in:rise={{ duration: 160 }}
				>
					<a class="person" href={hrefFor(p)} onclick={(e) => openPerson(e, p)}>
						<Avatar name={p.name} face={faceFor(p.rota)} size={40} />
						<span class="names">
							<span class="name">{p.name}{p.you ? ' (you)' : ''}</span>
							<span class="sub">
								<span class="main-job">
									{#if p.jobs.length}
										{p.jobs[0].label}{p.jobs.length > 1
											? ' and ' + (p.jobs.length - 1) + ' more'
											: ''}
									{:else}
										No jobs yet
									{/if}
								</span>
								{#if p.pronouns}<span class="dot" aria-hidden="true">
										&middot;
									</span>{p.pronouns}{/if}
							</span>
						</span>
						<span class="chips"><JobChips jobs={p.jobs} /></span>
						<span class="tags">
							{#each p.tags as t (t)}<Badge tone="info">{t}</Badge>{/each}
						</span>
						<span class="does">{p.does ?? ''}</span>
						<span class="go" aria-hidden="true"><Icon name="chevron" size={18} /></span>
					</a>
				</li>
			{/each}
		</ul>
	{:else if data.people.length}
		<EmptyState title="Nobody matches that" icon="search">
			Try another job, or clear the name box.
		</EmptyState>
	{:else}
		<EmptyState title="Nobody is listed yet" icon="team">
			People show here once they are on the Roster.
		</EmptyState>
	{/if}
</div>

<Sheet bind:open={() => !!selected, setOpen} title={panel?.name ?? 'Profile'} side="right">
	{#if panel}
		<ProfilePanel person={panel} moderate={data.moderate} peopleLink={data.peopleLink} />
	{/if}
</Sheet>

<style>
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
		gap: 2px;
		min-width: 0;
	}
	.name {
		font-weight: 700;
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
	.dot {
		margin: 0 2px;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 4px;
	}
	.does,
	.chips {
		display: none;
	}
	.go {
		color: var(--ink3);
		display: grid;
		place-items: center;
	}
	@media (min-width: 900px) {
		.person {
			grid-template-columns: 40px minmax(160px, 0.7fr) minmax(0, 1.5fr) auto minmax(0, 1fr) 18px;
		}
		.main-job,
		.dot {
			display: none;
		}
		.chips {
			display: block;
			min-width: 0;
		}
		.does {
			display: block;
			color: var(--ink2);
			font-size: var(--t-sm);
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.person {
			transition: none;
		}
	}
</style>
