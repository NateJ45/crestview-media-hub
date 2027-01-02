<script lang="ts">
	// The AV team's "Scheduling" view, for leaders (/my/team/people?team=av&view=roster; it was
	// /admin/people): everybody on the hub's list in one table, what they can do, which services, how
	// often at most, and where the email goes. It only shows. A name opens the same panel as the list
	// beside it (ProfilePanel), where each of these is one press. Contact details of everybody are
	// here only (`rota.read`); the hub keeps no phone numbers.
	import { goto } from '$app/navigation';
	import { Button, DataTable, EmptyState, FilterBar } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import { copyText } from '#lib/components/ui/context-menu.svelte.js';
	import { copyJoinLink } from '#lib/components/admin/JoinLink.svelte';
	import { fmtDay } from '#lib/admin-format.js';
	import { plural } from '#lib/format.js';
	import { jobLine } from '#lib/people-list.js';
	import { servicesLabel } from '#lib/roster-edit.js';
	import type { RosterDesk } from '#lib/server/roster-route.js';

	let {
		desk,
		onadd,
		panelHref
	}: {
		desk: RosterDesk;
		/** Opens the page's one "Add person" sheet (`AddPerson`). */
		onadd: () => void;
		/** This page with that person's panel open; left out where there is no panel (the pastor reads). */
		panelHref?: (rota: string) => string;
	} = $props();

	type Person = (typeof desk.people)[number];
	const onIt = (p: Person) => p.status === 'On rota';
	const jobsOf = (p: Person) => desk.jobs[p.rota] ?? [];

	// What they like, as the volunteer or an old list said it: a second, quiet line under their jobs.
	const LIKES: [keyof Person['prefs'], string][] = [
		['fav', 'Likes'],
		['never', 'Never'],
		['notRunning', 'Not running'],
		['with', 'With'],
		['notWith', 'Not with']
	];
	const likes = (p: Person) =>
		LIKES.flatMap(([k, word]) => (p.prefs[k] ? [`${word} ${p.prefs[k]}`] : [])).join(' · ');

	let show = $state('all');
	let q = $state('');
	let job = $state('');
	// The jobs somebody here has, in the order of the job list.
	const jobOptions = $derived(
		desk.jobList.filter((j) => desk.people.some((p) => jobsOf(p).some((h) => h.job === j.value)))
	);
	const showWords: Record<string, string> = {
		on: 'On the schedule',
		off: 'Not on the schedule'
	};
	// What is in force, as removable chips under the toolbar (with Clear and the result count).
	const applied = $derived([
		...(show !== 'all'
			? [{ key: 'show', label: showWords[show] ?? show, onremove: () => (show = 'all') }]
			: []),
		...(job
			? [
					{
						key: 'job',
						label: jobOptions.find((o) => o.value === job)?.label ?? job,
						onremove: () => (job = '')
					}
				]
			: []),
		...(q.trim() ? [{ key: 'q', label: `Name: ${q.trim()}`, onremove: () => (q = '') }] : [])
	]);
	const clearAll = () => {
		show = 'all';
		job = '';
		q = '';
	};
	const list = $derived(
		desk.people.filter((p) => {
			if (show !== 'all' && onIt(p) !== (show === 'on')) return false;
			if (job && !jobsOf(p).some((h) => h.job === job)) return false;
			const needle = q.trim().toLowerCase();
			return !needle || `${p.rota} ${p.full}`.toLowerCase().includes(needle);
		})
	);
	const onCount = $derived(desk.people.filter(onIt).length);

	const profileHref = (p: Person) => `/admin/people/${encodeURIComponent(p.rota)}`;
	// Every item is on the row or in the panel it opens.
	const rowMenu = (p: Person) => [
		p.email
			? [
					{ label: 'Email', icon: 'mail' as const, href: `mailto:${p.email}` },
					{
						label: 'Copy email address',
						onselect: () => copyText(p.email, 'Email address copied.')
					}
				]
			: [],
		[{ label: 'Full profile', icon: 'user' as const, href: profileHref(p) }]
	];

	// A phone row is the person and their jobs; the rest is one press away, in the panel.
	const off = () => true;
	const columns: Column<Person>[] = [
		{
			key: 'rota',
			label: 'Name',
			type: 'person',
			sub: (p) =>
				[
					p.full !== p.rota && p.full,
					!onIt(p) && 'not on the schedule',
					p.until && `until ${fmtDay(p.until)}`
				]
					.filter(Boolean)
					.join(' · '),
			role: 'primary',
			minWidth: '12rem'
		},
		{ key: 'jobs', label: 'Jobs', type: 'custom', role: 'secondary', minWidth: '15rem' },
		{
			key: 'services',
			label: 'Services',
			type: 'text',
			value: (p) => (p.services ? servicesLabel(p.services) : ''),
			role: 'meta',
			phoneHide: off,
			minWidth: '9rem'
		},
		{
			key: 'max',
			label: 'Most a month',
			type: 'text',
			value: (p) => (p.maxPerMonth ? String(p.maxPerMonth) : 'No limit'),
			role: 'meta',
			phoneHide: off,
			minWidth: '8rem'
		},
		{
			key: 'email',
			label: 'Email',
			type: 'custom',
			role: 'meta',
			phoneHide: off,
			minWidth: '13rem'
		}
	];
</script>

<!-- One solid button; the join link sits beside it, quiet. -->
<div class="bar">
	<span class="count">
		{plural(desk.people.length, 'person', 'people')}, {onCount} on the schedule
	</span>
	<div class="acts">
		<Button type="button" variant="quiet" icon="link" onclick={copyJoinLink}>Copy join link</Button>
		{#if desk.canEdit}
			<Button type="button" icon="plus" onclick={onadd}>Add person</Button>
		{/if}
	</div>
</div>

{#if desk.people.length === 0}
	<EmptyState title="Nobody is on the list yet" icon="team">Add the first person above.</EmptyState>
{:else}
	<!-- A name opens the panel over this table, so the page stays where it is. -->
	<div data-sveltekit-reset="false">
		<DataTable
			{columns}
			rows={list}
			rowKey={(p) => p.rota}
			href={(p) => panelHref?.(p.rota) ?? profileHref(p)}
			rowmenu={rowMenu}
			caption="Everybody on the list: jobs, services, how often and email"
		>
			{#snippet toolbar()}
				<FilterBar
					tour="list-tools"
					label="Find people"
					searchLabel="Find a name"
					placeholder="Find a name"
					bind:q
					filters={[
						{
							key: 'show',
							label: 'Show',
							any: `Everyone (${desk.people.length})`,
							value: show === 'all' ? '' : show,
							onpick: (v) =>
								v === 'under18'
									? goto('/admin/people/safeguarding?view=under-18')
									: (show = v || 'all'),
							options: [
								{ value: 'on', label: showWords.on, count: onCount },
								{ value: 'off', label: showWords.off, count: desk.people.length - onCount },
								...(desk.under18 !== null
									? [{ value: 'under18', label: 'Under 18s', count: desk.under18 }]
									: [])
							]
						},
						...(jobOptions.length
							? [
									{
										key: 'job',
										label: 'Job',
										any: 'Any job',
										value: job,
										onpick: (v: string) => (job = v),
										options: jobOptions
									}
								]
							: [])
					]}
					{applied}
					onclear={clearAll}
					count={applied.length
						? `${list.length} of ${plural(desk.people.length, 'person', 'people')}`
						: undefined}
				></FilterBar>
			{/snippet}
			{#snippet cell(p, col)}
				{#if col.key === 'jobs'}
					<span class="line">{jobLine(jobsOf(p)) || 'No jobs yet'}</span>
					{#if likes(p)}<span class="line quiet">{likes(p)}</span>{/if}
				{:else if p.email}
					<span class="line">{p.email}</span>
				{:else}
					<span class="line quiet">No email{onIt(p) ? ', so they cannot sign in' : ''}</span>
				{/if}
			{/snippet}
			{#snippet empty()}
				<EmptyState title="Nobody matches that" icon="user">
					Try part of a first name, or show everyone.
				</EmptyState>
			{/snippet}
		</DataTable>
	</div>
{/if}

<style>
	.line {
		display: block;
		overflow-wrap: anywhere;
	}
	.quiet {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-4);
	}
	.count {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
</style>
