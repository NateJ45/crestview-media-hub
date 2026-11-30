<script lang="ts">
	// Team directory: a card per person filling the width, filter chips by job and for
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
		Chip,
		ChipRow,
		EmptyState,
		Field,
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
	const stay = { noScroll: true, keepFocus: true, replaceState: true };
	function openPerson(e: MouseEvent, p: DirectoryPerson) {
		if (e.metaKey || e.ctrlKey || e.shiftKey) return;
		e.preventDefault();
		void goto(hrefFor(p), stay);
	}
	function setOpen(open: boolean) {
		if (!open && who) void goto('/my/team', stay);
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

	<div class="tools">
		<ChipRow label="Show" tour="directory-filters">
			{#each chips as c (c.id)}
				<Chip
					label={c.label}
					selected={filter === c.id}
					tone={c.tone || 'acc'}
					icon={c.id in JOB_ICONS
						? JOB_ICONS[c.id as keyof typeof JOB_ICONS]
						: c.id === 'coordinators'
							? 'medal'
							: 'team'}
					onclick={() => (filter = c.id)}
				/>
			{/each}
		</ChipRow>
		<div class="find" data-tour="directory-find">
			<Field
				hideLabel
				label="Find by name"
				placeholder="Find by name"
				id="find-name"
				type="search"
				icon="search"
				bind:value={query}
			/>
		</div>
	</div>

	<p class="visually-hidden" role="status">
		{shown.length}
		{shown.length === 1 ? 'person' : 'people'} shown
	</p>

	{#if shown.length}
		<ul class="grid">
			{#each shown as p, n (p.rota)}
				<li
					data-tour={n === 0 ? 'person-card' : undefined}
					animate:listFlip
					in:rise={{ duration: 160 }}
				>
					<a class="person" href={hrefFor(p)} onclick={(e) => openPerson(e, p)}>
						<span class="top">
							<Avatar name={p.name} face={faceFor(p.rota)} size={56} />
							<span class="names">
								<span class="name">{p.name}{p.you ? ' (you)' : ''}</span>
								{#if p.pronouns}<span class="sub">{p.pronouns}</span>{/if}
								{#if p.tags.length}
									<span class="tags">
										{#each p.tags as t (t)}<Badge tone="info">{t}</Badge>{/each}
									</span>
								{/if}
							</span>
						</span>
						<JobChips jobs={p.jobs} />
						<span class="does">{p.does ?? ''}</span>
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
	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3) var(--s-4);
	}
	.tools > :global(.chips) {
		flex: 1 1 360px;
	}
	.find {
		flex: 0 1 260px;
		min-width: min(100%, 200px);
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr));
		gap: var(--gutter);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		min-width: 0;
	}
	.person {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
		padding: var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
		color: var(--ink);
		text-decoration: none;
		box-shadow: var(--e-1);
		transition:
			border-color var(--dur-1) var(--ease-out),
			box-shadow var(--dur-2) var(--ease-out),
			transform var(--dur-2) var(--ease-out);
	}
	.person:hover {
		border-color: var(--acc);
		box-shadow: var(--e-2);
		transform: translateY(-2px);
	}
	.person:active {
		transform: translateY(0);
	}
	.top {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	.names {
		display: grid;
		gap: 2px;
		min-width: 0;
	}
	.name {
		font-size: var(--t-lg);
		font-weight: 700;
		overflow-wrap: anywhere;
	}
	.sub {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
	}
	.does {
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
	@media (prefers-reduced-motion: reduce) {
		.person {
			transition: none;
		}
		.person:hover {
			transform: none;
		}
	}
</style>
