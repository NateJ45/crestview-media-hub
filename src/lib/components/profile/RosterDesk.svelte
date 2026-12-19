<script lang="ts">
	// The AV Roster, the leaders' view of People (/my/team/people, step 11; it was /admin/people): the whole
	// Roster as one table (it was two pages, People and Roster, until 2026-12-10): who, status, how to
	// reach them, what they like. Contact details show here only (rota.read). The hub never keeps phone numbers. Coordinators (roster.edit) add
	// someone and edit status, last Sunday, email, services and the monthly limit in a sheet: a
	// Save button, never a write on a keystroke; a stale or refused answer shows beside its field.
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import {
		Button,
		DataTable,
		EmptyState,
		Field,
		FieldGroup,
		FieldRow,
		FilterBar,
		Hidden,
		Sheet,
		StaleNote
	} from '#lib/components/ui/index.js';

	import type { Column } from '#lib/components/ui/index.js';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { TRAINING_INFO, TRAINING_JOBS } from '#lib/admin-info.js';
	import LeftBehind from '#lib/components/admin/LeftBehind.svelte';
	import { copyJoinLink } from '#lib/components/admin/JoinLink.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import { plural } from '#lib/format.js';
	import {
		CREATIVE_ROTA_YES,
		ROSTER_STATUSES,
		servicesInOrder,
		servicesLabel,
		type RosterField
	} from '#lib/roster-edit.js';
	import { fmtDay } from '#lib/admin-format.js';
	import type { RosterDesk } from '#lib/server/roster-route.js';

	let { desk: data }: { desk: RosterDesk } = $props();
	// What the last save said, shown until the next one (set from the form's own answer).
	let flash = $state('');

	type Person = (typeof data.people)[number];
	const prefLabels: [keyof Person['prefs'], string][] = [
		['fav', 'Likes'],
		['never', 'Never'],
		['notRunning', 'Not running'],
		['with', 'Pair with'],
		['notWith', 'Not with']
	];

	let show = $state('all');
	let q = $state('');
	let jobFilter = $state('');
	const jobOptions = TRAINING_JOBS.map((j) => ({ value: j, label: TRAINING_INFO[j].job }));
	// How far along each job someone is, from the training list (Trained or Learning).
	const levels = $derived(new Map(data.training.map((t) => [t.rota, t.jobs])));
	const jobLevel = (p: Person, job: string) => {
		const l = levels.get(p.rota)?.find((j) => j.job === job)?.level;
		return l === 'Trained' ? 'trained' : l === 'Training' ? 'learning' : 'none';
	};
	const jobsLine = (p: Person) => {
		const trained = TRAINING_JOBS.filter((j) => jobLevel(p, j) === 'trained').length;
		const learning = TRAINING_JOBS.filter((j) => jobLevel(p, j) === 'learning').length;
		return trained + learning === 0
			? 'Not trained on a job yet'
			: [trained && `Trained on ${trained}`, learning && `learning ${learning}`]
					.filter(Boolean)
					.join(', ');
	};
	const showWords: Record<string, string> = { on: 'On rota', off: 'Not on rota' };
	// What is in force, as removable chips under the toolbar (with Clear and the result count).
	const applied = $derived([
		...(show !== 'all'
			? [{ key: 'show', label: showWords[show] ?? show, onremove: () => (show = 'all') }]
			: []),
		...(jobFilter
			? [
					{
						key: 'job',
						label: `${TRAINING_INFO[jobFilter as (typeof TRAINING_JOBS)[number]].job}, trained or learning`,
						onremove: () => (jobFilter = '')
					}
				]
			: []),
		...(q.trim() ? [{ key: 'q', label: `Name: ${q.trim()}`, onremove: () => (q = '') }] : [])
	]);
	const clearAll = () => {
		show = 'all';
		jobFilter = '';
		q = '';
	};
	const onRota = $derived(data.people.filter((p) => p.status === 'On rota'));
	const list = $derived(
		data.people.filter((p) => {
			if (show === 'on' && p.status !== 'On rota') return false;
			if (show === 'off' && p.status === 'On rota') return false;
			if (jobFilter && jobLevel(p, jobFilter) === 'none') return false;
			const needle = q.trim().toLowerCase();
			return !needle || `${p.rota} ${p.full}`.toLowerCase().includes(needle);
		})
	);
	const notes = (p: Person) =>
		prefLabels.filter(([k]) => p.prefs[k]).map(([k, label]) => `${label}: ${p.prefs[k]}`);

	// A phone row: the person (name and full name), their status chip, then one quiet line of
	// how to reach them, services and how often; preferences only when there are some.
	const columns = $derived<Column<Person>[]>([
		{
			key: 'rota',
			label: 'Person',
			type: 'person',
			sub: (p) =>
				[p.full, p.status !== 'On rota' ? p.status : '', p.until ? `until ${fmtDay(p.until)}` : '']
					.filter(Boolean)
					.join(' · '),
			role: 'primary',
			minWidth: '11rem'
		},
		// The phone row keeps the way to reach them; the address is in the table and on the
		// person's page (global .phone-hide).
		{
			key: 'best',
			label: 'Email',
			type: 'custom',
			role: 'secondary',
			phoneHide: (p) => !p.email,
			minWidth: '14rem'
		},
		{
			key: 'reach',
			label: 'Prefers',
			type: 'text',
			value: (p) => (p.best ? p.best.toLowerCase() : ''),
			role: 'meta',
			phoneHide: () => true,
			minWidth: '9rem'
		},
		{
			key: 'services',
			label: 'Services',
			type: 'text',
			value: (p) => p.services,
			role: 'meta',
			phoneHide: () => true,
			minWidth: '15rem'
		},
		{
			key: 'max',
			label: 'Most a month',
			type: 'number',
			value: (p) => p.maxPerMonth,
			role: 'meta',
			phoneHide: () => true,
			minWidth: '9rem'
		},
		{
			key: 'jobs',
			label: 'Jobs',
			type: 'custom',
			role: 'secondary',
			phoneHide: () => true,
			minWidth: '12rem'
		},
		{
			key: 'prefs',
			label: 'Preferences',
			type: 'custom',
			role: 'detail',
			phoneHide: () => true,
			minWidth: '9rem'
		},
		...(data.canEdit ? [{ key: 'act', label: 'Actions', type: 'actions' } as Column<Person>] : [])
	]);

	// ----- Edit one person -----
	const serviceOptions = $derived([
		...servicesInOrder(data.choices.services).map((v) => ({ value: v, label: servicesLabel(v) }))
	]);
	const maxOptions = $derived([
		{ value: '', label: 'No limit' },
		...data.choices.maxPerMonth.map((v) => ({ value: v, label: v }))
	]);
	const statusOptions = ROSTER_STATUSES.map((v) => ({ value: v, label: v }));
	// Roster D: blank means never answered, and the Wednesday email then goes to anyone on a rota.
	const getsOptions = [
		{ value: '', label: 'While on a rota' },
		{ value: 'Yes', label: 'Yes' },
		{ value: 'No', label: 'No' }
	];
	const creativeOptions = [
		{ value: '', label: 'No' },
		{ value: CREATIVE_ROTA_YES, label: 'Yes' }
	];

	let editing = $state(false);
	let busy = $state(false);
	let who = $state('');
	let vals = $state<Record<RosterField, string>>({
		status: '',
		until: '',
		email: '',
		services: '',
		maxPerMonth: '',
		getsRota: '',
		creativeRota: ''
	});
	// What the Sheet held when the sheet opened: sent back as `expected` so a change made
	// meanwhile is refused, never overwritten.
	let was = $state<Record<RosterField, string>>({
		status: '',
		until: '',
		email: '',
		services: '',
		maxPerMonth: '',
		getsRota: '',
		creativeRota: ''
	});
	let problem = $state<{ field?: string; message: string } | null>(null);
	// A field someone else changed in the Sheet while this form was open: what it holds now.
	let theirs = $state<{ field: RosterField; value: string } | null>(null);
	let whoFull = $state('');
	const FIELD_WORDS: Record<RosterField, string> = {
		status: 'Status',
		until: 'Last Sunday',
		email: 'Email',
		services: 'Services',
		maxPerMonth: 'Most a month',
		getsRota: 'Rota email',
		creativeRota: 'Photo and Video'
	};
	const changed = $derived(
		(Object.keys(vals) as RosterField[]).filter((k) => vals[k] !== was[k] || theirs?.field === k)
	);
	// Checked as the person leaves the field, so a slip shows before Save, not after.
	let emailTouched = $state(false);
	const emailSlip = (v: string) =>
		v.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())
			? 'Enter the whole address, like name@example.com.'
			: null;
	const theirWords = (f: RosterField, v: string) =>
		!v
			? 'blank'
			: f === 'services'
				? servicesLabel(v)
				: f === 'until'
					? fmtDay(v)
					: f === 'creativeRota'
						? 'Yes'
						: f === 'getsRota'
							? (getsOptions.find((o) => o.value === v)?.label ?? v)
							: v;

	// Jobs they still hold that this save would leave without them (leaving.ts): all of them when
	// set Not on rota, those after a new last Sunday.
	let openThem = $state(true);
	const jobsAhead = (name: string) => data.future[name.trim().toLowerCase()] ?? [];
	const leftBehind = $derived.by(() => {
		if (vals.status === 'Not on rota' && was.status !== 'Not on rota') return jobsAhead(who);
		if (vals.until && vals.until !== was.until)
			return jobsAhead(who).filter((j) => j.date > vals.until);
		return [];
	});
	const toOpen = $derived(leftBehind.filter((j) => j.mine));

	function openEdit(p: Person) {
		openThem = true;
		who = p.rota;
		whoFull = p.full ?? '';
		theirs = null;
		emailTouched = false;
		vals = {
			status: p.status ?? '',
			until: p.until ?? '',
			email: p.email ?? '',
			services: p.services ?? '',
			maxPerMonth: String(p.maxPerMonth ?? ''),
			getsRota: p.getsRota === undefined ? '' : p.getsRota ? 'Yes' : 'No',
			creativeRota: p.creativeRota ? CREATIVE_ROTA_YES : ''
		};
		was = { ...vals };
		problem = null;
		editing = true;
	}
	const err = (f: RosterField) =>
		problem?.field === f && theirs?.field !== f
			? problem.message
			: f === 'email' && emailTouched
				? emailSlip(vals.email)
				: null;

	// ----- Add someone -----
	let adding = $state(false);
	let addBusy = $state(false);
	let nName = $state('');
	let nEmail = $state('');
	let nServices = $state('Both');
	let nOn = $state(false);
	let nCreative = $state(false);
	let addProblem = $state<{ field?: string; message: string } | null>(null);
	let addTouched = $state(false);
	const addErr = (f: string) =>
		addProblem?.field === f
			? addProblem.message
			: f === 'email' && addTouched
				? emailSlip(nEmail)
				: null;
	// What the schedule will call them: the first name, as the Sheet makes it.
	const shortName = $derived(nName.trim().split(/\s+/)[0] ?? '');
	const addDirty = $derived(!!(nName.trim() || nEmail.trim()));
	function openAdd() {
		addTouched = false;
		nName = nEmail = '';
		nServices = 'Both';
		nOn = false;
		nCreative = false;
		addProblem = null;
		adding = true;
	}
	// "Add someone" to AV on the People page (?add=1) opens the sheet, once.
	onMount(() => {
		if (data.canEdit && page.url.searchParams.get('add') === '1') openAdd();
	});
	// "Add <name> to the Roster" on an enquiry card (?from=<number>): the sheet opens once, filled
	// with what the enquiry already holds, so nothing is retyped (package 6 of the flow audit).
	const prefill = $derived(data.canEdit ? data.prefill : null);
	let prefilled = $state('');
	$effect(() => {
		if (!prefill || prefilled === prefill.id) return;
		prefilled = prefill.id;
		openAdd();
		nName = prefill.name;
		nEmail = prefill.email;
		nOn = prefill.ready && !!prefill.email;
		nCreative = prefill.creative;
	});
	const fromNote = $derived(
		prefill && prefilled === prefill.id
			? `From their Try a Sunday form: ${prefill.jobs}.${prefill.email ? '' : ' They gave a phone number, so add their email to let them sign in.'}`
			: undefined
	);
</script>

<!-- One solid button; the join link sits beside it, quiet. -->
<div class="bar">
	<span class="count">{plural(data.people.length, 'person', 'people')}</span>
	<div class="acts">
		<Button type="button" variant="quiet" icon="link" onclick={copyJoinLink}>Copy join link</Button>
		{#if data.canEdit}
			<Button type="button" icon="plus" onclick={openAdd}>Add someone</Button>
		{/if}
	</div>
</div>

{#if flash}
	<Notice>{flash} The page catches up in a few seconds.</Notice>
{/if}

{#if data.people.length === 0}
	<EmptyState title="The Roster tab is empty in the rota copy" icon="team">
		People added to the Roster tab show up here a few seconds later.
	</EmptyState>
{:else}
	<DataTable
		{columns}
		rows={list}
		rowKey={(p) => p.rota}
		href={(p) => `/admin/people/${encodeURIComponent(p.rota)}`}
		caption="Everyone on the Roster"
		rowmenu={(p) => [[{ label: 'Edit', icon: 'edit', onselect: () => openEdit(p) }]]}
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
						any: `Everyone (${data.people.length})`,
						value: show === 'all' ? '' : show,
						onpick: (v) =>
							v === 'under18'
								? goto('/admin/people/safeguarding?view=under-18')
								: (show = v || 'all'),
						options: [
							{ value: 'on', label: 'On rota', count: onRota.length },
							{ value: 'off', label: 'Not on rota', count: data.people.length - onRota.length },
							...(data.under18 !== null
								? [{ value: 'under18', label: 'Under 18s', count: data.under18 }]
								: [])
						]
					},
					{
						key: 'job',
						label: 'Trained or learning on',
						any: 'Every job',
						value: jobFilter,
						onpick: (v) => (jobFilter = v),
						options: jobOptions
					}
				]}
				{applied}
				onclear={clearAll}
				count={applied.length
					? `${list.length} of ${plural(data.people.length, 'person', 'people')}`
					: undefined}
			></FilterBar>
		{/snippet}
		{#snippet cell(p, col)}
			{#if col.key === 'jobs'}
				<span class="line">{jobsLine(p)}</span>
			{:else if col.key === 'best'}
				{p.email ?? ''}
			{:else}
				{#each notes(p) as n (n)}<span class="line">{n}</span>{/each}
			{/if}
		{/snippet}
		{#snippet actions(p)}
			<Button
				type="button"
				variant="secondary"
				size="sm"
				aria-label="Edit {p.rota}"
				onclick={() => openEdit(p)}
			>
				Edit
			</Button>
		{/snippet}
		{#snippet empty()}
			<EmptyState title="Nobody matches that" icon="user">
				Try part of a first name, or show everyone.
			</EmptyState>
		{/snippet}
	</DataTable>
{/if}

{#if data.canEdit}
	<Sheet
		bind:open={editing}
		side="right"
		size="tall"
		title="Edit {who}"
		subtitle={whoFull && whoFull !== who ? whoFull : undefined}
		dirty={changed.length > 0}
		note={busy
			? 'Saving. This can take a few seconds.'
			: changed.length
				? `Changed: ${changed.map((k) => FIELD_WORDS[k]).join(', ')}.`
				: 'Change something first.'}
	>
		<form
			id="roster-person"
			method="POST"
			action="?/rosterPerson"
			use:enhance={() => {
				busy = true;
				problem = null;
				theirs = null;
				return async ({ update, result }) => {
					await update({ reset: false, invalidateAll: result.type === 'success' });
					if (result.type === 'success') {
						flash = (result.data as { message?: string } | undefined)?.message ?? '';
						// Nothing left to lose, so the drawer closes without asking.
						was = { ...vals };
						editing = false;
					}
					if (result.type === 'failure') {
						const d = result.data as { field?: string; message?: string; current?: string };
						problem = { field: d.field, message: d.message ?? 'Could not save.' };
						// "Save again to replace theirs": the next save expects what the Sheet holds now.
						if (d.field && d.current !== undefined) {
							was[d.field as RosterField] = d.current;
							theirs = { field: d.field as RosterField, value: d.current };
						}
					}
					busy = false;
				};
			}}
		>
			{#snippet stale(f: RosterField)}
				{#if theirs?.field === f}
					<StaleNote
						title="Someone changed this while you were editing."
						onuse={() => {
							vals[f] = theirs?.value ?? '';
							theirs = null;
							problem = null;
						}}
					>
						It now says {theirWords(f, theirs.value)}. Save again to keep yours.
					</StaleNote>
				{/if}
			{/snippet}
			<Hidden
				fields={{
					name: who,
					...Object.fromEntries(Object.entries(was).map(([k, v]) => ['expected_' + k, v]))
				}}
			/>
			{#if problem && !problem.field}<Notice bad>{problem.message}</Notice>{/if}
			<FieldGroup label="On the rota">
				<Field
					label="Status"
					id="rp-status"
					name="status"
					type="select"
					options={statusOptions}
					bind:value={vals.status}
					error={err('status')}
					hint="Not on rota keeps them on the Roster, but off the schedule and the emails."
				/>
				{@render stale('status')}
				<Field
					label="Last Sunday on the rota"
					id="rp-until"
					name="until"
					type="date"
					optional
					bind:value={vals.until}
					error={err('until')}
					hint="Leave blank to keep them on. After this day they move to Not on rota by themselves."
				/>
				{@render stale('until')}
			</FieldGroup>
			{#if leftBehind.length}
				<LeftBehind
					{who}
					jobs={leftBehind}
					off={vals.status === 'Not on rota'}
					bind:open={openThem}
				/>
			{/if}
			<FieldGroup label="How to reach them">
				<Field
					label="Email"
					id="rp-email"
					name="email"
					type="email"
					autocomplete="off"
					bind:value={vals.email}
					error={err('email')}
					onblur={() => (emailTouched = true)}
					hint="The weekly email goes here, and it is how they sign in to the hub. The hub never keeps phone numbers."
				/>
				{@render stale('email')}
			</FieldGroup>
			<FieldGroup label="What they serve on" hint={fromNote}>
				<FieldRow>
					<Field
						label="Services"
						id="rp-services"
						name="services"
						type="select"
						options={serviceOptions}
						bind:value={vals.services}
						error={err('services')}
					/>
					<Field
						label="Most Sundays a month"
						id="rp-max"
						name="maxPerMonth"
						type="select"
						options={maxOptions}
						bind:value={vals.maxPerMonth}
						error={err('maxPerMonth')}
					/>
				</FieldRow>
				{@render stale('services')}
				{@render stale('maxPerMonth')}
				<Field
					label="Gets the rota email"
					id="rp-gets"
					name="getsRota"
					type="select"
					options={getsOptions}
					bind:value={vals.getsRota}
					error={err('getsRota')}
					hint="The Wednesday email with who is on. Yes also works for someone not on the rota, like church staff."
				/>
				{@render stale('getsRota')}
				<Field
					label="Photo and Video"
					id="rp-creative"
					name="creativeRota"
					type="select"
					options={creativeOptions}
					bind:value={vals.creativeRota}
					error={err('creativeRota')}
					hint="Yes lets leaders put them on Photo or Video, even when they are not on the AV rota."
				/>
				{@render stale('creativeRota')}
			</FieldGroup>
		</form>
		{#snippet footer()}
			<Button type="button" variant="secondary" onclick={() => (editing = false)}>Cancel</Button>
			<Button
				type="submit"
				form="roster-person"
				{busy}
				busyLabel="Saving"
				disabled={changed.length === 0 || !!emailSlip(vals.email)}
			>
				{theirs
					? 'Save again'
					: openThem && toOpen.length
						? `Save and open ${toOpen.length} ${toOpen.length === 1 ? 'job' : 'jobs'}`
						: 'Save changes'}
			</Button>
		{/snippet}
	</Sheet>

	<Sheet
		bind:open={adding}
		side="right"
		size="tall"
		title="Add someone"
		subtitle="They are added to the Roster. Nobody is emailed."
		dirty={addDirty}
		note={addBusy
			? 'Adding them. This can take a few seconds.'
			: nName.trim()
				? undefined
				: 'Start with their name.'}
	>
		<form
			id="roster-add"
			method="POST"
			action="?/rosterAdd"
			class="rform"
			use:enhance={() => {
				addBusy = true;
				addProblem = null;
				return async ({ update, result }) => {
					await update({ reset: false, invalidateAll: result.type === 'success' });
					if (result.type === 'success') {
						flash = (result.data as { message?: string } | undefined)?.message ?? '';
						nName = nEmail = '';
						adding = false;
					}
					if (result.type === 'failure') {
						const d = result.data as { field?: string; message?: string };
						addProblem = { field: d.field, message: d.message ?? 'Could not add them.' };
					}
					addBusy = false;
				};
			}}
		>
			{#if addProblem && !addProblem.field}<Notice bad>{addProblem.message}</Notice>{/if}
			<FieldGroup label="Who they are">
				<Field
					label="Full name"
					id="ra-name"
					name="name"
					autocomplete="off"
					bind:value={nName}
					error={addErr('name')}
					hint={shortName
						? `The schedule will call them ${shortName}.`
						: 'First and last name. The schedule uses the first name.'}
				/>
				<Field
					label="Email"
					id="ra-email"
					name="email"
					type="email"
					autocomplete="off"
					bind:value={nEmail}
					error={addErr('email')}
					onblur={() => (addTouched = true)}
					hint="For the weekly email, and how they sign in to the hub. The hub never keeps phone numbers."
				/>
			</FieldGroup>
			<FieldGroup label="What they serve on" hint={fromNote}>
				<Field
					label="Services"
					id="ra-services"
					name="services"
					type="select"
					options={serviceOptions}
					bind:value={nServices}
				/>
				<Field
					label="Put them on the rota now"
					id="ra-on"
					name="onRota"
					type="checkbox"
					bind:checked={nOn}
					hint="Leave this off and they are added as Not on rota: on the Roster, but not scheduled or emailed yet."
				/>
				{#if nCreative || prefill?.creative}
					<Field
						label="Put them on the Creative rota"
						id="ra-creative"
						name="creativeRota"
						type="checkbox"
						bind:checked={nCreative}
						hint="For Photo and Video Sundays. They show on the Creative team list straight away."
					/>
				{/if}
			</FieldGroup>
		</form>
		{#snippet footer()}
			<Button type="button" variant="secondary" onclick={() => (adding = false)}>Cancel</Button>
			<Button
				type="submit"
				form="roster-add"
				busy={addBusy}
				busyLabel="Adding"
				disabled={!nName.trim() || !!emailSlip(nEmail)}
			>
				{shortName ? `Add ${shortName}` : 'Add to the Roster'}
			</Button>
		{/snippet}
	</Sheet>
{/if}

<style>
	.line {
		display: block;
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
		color: var(--ink3);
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
