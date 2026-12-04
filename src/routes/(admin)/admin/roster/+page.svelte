<script lang="ts">
	// The Roster tab as a table: who, status, how to reach them, what they like. Contact details
	// show here only (rota.read). Phone numbers stay in the Sheet. Coordinators (roster.edit) add
	// someone and edit status, last Sunday, email, services and the monthly limit in a sheet: a
	// Save button, never a write on a keystroke; a stale or refused answer shows beside its field.
	import { enhance } from '$app/forms';
	import {
		Button,
		DataTable,
		EmptyState,
		Field,
		FilterBar,
		Hidden,
		Sheet,
		StatusChip
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import { plural } from '#lib/format.js';
	import {
		CREATIVE_ROTA_YES,
		ROSTER_STATUSES,
		servicesLabel,
		type RosterField
	} from '#lib/roster-edit.js';
	import { fmtDay } from '../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const flash = $derived(
		form as { ok?: boolean; message?: string; field?: string; current?: string } | null
	);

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
	const showWords: Record<string, string> = { on: 'On rota', off: 'Not on rota' };
	// What is in force, as removable chips under the toolbar (with Clear and the result count).
	const applied = $derived([
		...(show !== 'all'
			? [{ key: 'show', label: showWords[show] ?? show, onremove: () => (show = 'all') }]
			: []),
		...(q.trim() ? [{ key: 'q', label: `Name: ${q.trim()}`, onremove: () => (q = '') }] : [])
	]);
	const clearAll = () => {
		show = 'all';
		q = '';
	};
	const onRota = $derived(data.people.filter((p) => p.status === 'On rota'));
	const list = $derived(
		data.people.filter((p) => {
			if (show === 'on' && p.status !== 'On rota') return false;
			if (show === 'off' && p.status === 'On rota') return false;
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
			sub: (p) => p.full,
			role: 'primary',
			minWidth: '13rem'
		},
		{ key: 'status', label: 'Status', type: 'custom', role: 'status' },
		// The phone row keeps the way to reach them; the address is in the table and on the
		// person's page (global .phone-hide).
		{
			key: 'best',
			label: 'Best way to reach',
			type: 'custom',
			role: 'secondary',
			phoneHide: (p) => !p.best
		},
		{ key: 'services', label: 'Services', type: 'text', value: (p) => p.services, role: 'meta' },
		{
			key: 'max',
			label: 'Most a month',
			type: 'number',
			value: (p) => p.maxPerMonth,
			role: 'meta'
		},
		{
			key: 'prefs',
			label: 'Preferences',
			type: 'custom',
			role: 'detail',
			phoneHide: (p) => notes(p).length === 0
		},
		...(data.canEdit ? [{ key: 'act', label: 'Actions', type: 'actions' } as Column<Person>] : [])
	]);

	// ----- Edit one person -----
	const serviceOptions = $derived([
		...data.choices.services.map((v) => ({ value: v, label: servicesLabel(v, data.serviceNames) }))
	]);
	const maxOptions = $derived([
		{ value: '', label: 'No limit' },
		...data.choices.maxPerMonth.map((v) => ({ value: v, label: v }))
	]);
	const statusOptions = ROSTER_STATUSES.map((v) => ({ value: v, label: v }));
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
		creativeRota: ''
	});
	let problem = $state<{ field?: string; message: string } | null>(null);

	function openEdit(p: Person) {
		who = p.rota;
		vals = {
			status: p.status ?? '',
			until: p.until ?? '',
			email: p.email ?? '',
			services: p.services ?? '',
			maxPerMonth: String(p.maxPerMonth ?? ''),
			creativeRota: p.creativeRota ? CREATIVE_ROTA_YES : ''
		};
		was = { ...vals };
		problem = null;
		editing = true;
	}
	const err = (f: RosterField) => (problem?.field === f ? problem.message : null);

	// ----- Add someone -----
	let adding = $state(false);
	let addBusy = $state(false);
	let nName = $state('');
	let nEmail = $state('');
	let nServices = $state('Both');
	let nOn = $state(false);
	let addProblem = $state<{ field?: string; message: string } | null>(null);
	const addErr = (f: string) => (addProblem?.field === f ? addProblem.message : null);
	function openAdd() {
		nName = nEmail = '';
		nServices = 'Both';
		nOn = false;
		addProblem = null;
		adding = true;
	}
</script>

<!-- The one filled primary: docks by the thumb on a phone, at the right of the title from 640px. -->
<AdminHeader
	status={data.people.length
		? `${plural(data.people.length, 'person', 'people')} on the Roster. Phone numbers stay in the Sheet.`
		: 'Phone numbers stay in the Sheet.'}
	primary={data.canEdit ? { label: 'Add someone', icon: 'plus', onclick: openAdd } : undefined}
/>

{#if flash?.ok && flash.message}
	<Notice>{flash.message} The page catches up with the Sheet in a few seconds.</Notice>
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
		caption="People on the Roster"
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
						onpick: (v) => (show = v || 'all'),
						options: [
							{ value: 'on', label: 'On rota', count: onRota.length },
							{ value: 'off', label: 'Not on rota', count: data.people.length - onRota.length }
						]
					}
				]}
				{applied}
				onclear={clearAll}
				count={applied.length
					? `${list.length} of ${plural(data.people.length, 'person', 'people')}`
					: undefined}
			/>
		{/snippet}
		{#snippet cell(p, col)}
			{#if col.key === 'status'}
				<StatusChip
					state={p.status === 'On rota' ? 'state-on-rota' : 'state-off-rota'}
					label={p.status}
				/>
				{#if p.until}<span class="until adm-meta">until {fmtDay(p.until)}</span>{/if}
			{:else if col.key === 'best'}
				{p.best}
				{#if p.email}<span class="phone-hide">
						<br /><a href="mailto:{p.email}">{p.email}</a>
					</span>{/if}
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
	<Sheet bind:open={editing} title="Edit {who}">
		<form
			id="roster-person"
			method="POST"
			action="?/person"
			class="stack"
			use:enhance={() => {
				busy = true;
				problem = null;
				return async ({ update, result }) => {
					await update({ reset: false, invalidateAll: result.type === 'success' });
					if (result.type === 'success') editing = false;
					if (result.type === 'failure') {
						const d = result.data as { field?: string; message?: string; current?: string };
						problem = { field: d.field, message: d.message ?? 'Could not save.' };
						// "Save again to replace theirs": the next save expects what the Sheet holds now.
						if (d.field && d.current !== undefined) was[d.field as RosterField] = d.current;
					}
					busy = false;
				};
			}}
		>
			<Hidden
				fields={{
					name: who,
					...Object.fromEntries(Object.entries(was).map(([k, v]) => ['expected_' + k, v]))
				}}
			/>
			{#if problem && !problem.field}<Notice bad>{problem.message}</Notice>{/if}
			<Field
				label="Status"
				id="rp-status"
				name="status"
				type="select"
				options={statusOptions}
				bind:value={vals.status}
				error={err('status')}
				hint="Not on rota keeps them on the Roster but off the schedule and the emails."
			/>
			<Field
				label="Last Sunday on the rota"
				id="rp-until"
				name="until"
				type="date"
				optional
				bind:value={vals.until}
				error={err('until')}
				hint="Leave blank to keep them on the rota. After this day they are moved to Not on rota."
			/>
			<Field
				label="Email"
				id="rp-email"
				name="email"
				type="email"
				bind:value={vals.email}
				error={err('email')}
				hint="Used for the weekly email and to sign in to the hub."
			/>
			<div class="form-row">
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
					label="Most a month"
					id="rp-max"
					name="maxPerMonth"
					type="select"
					options={maxOptions}
					bind:value={vals.maxPerMonth}
					error={err('maxPerMonth')}
				/>
			</div>
			<Field
				label="Creative rota (Photo and Video)"
				id="rp-creative"
				name="creativeRota"
				type="select"
				options={creativeOptions}
				bind:value={vals.creativeRota}
				error={err('creativeRota')}
				hint="Can be put on Photo or Video, even when Not on the AV rota."
			/>
		</form>
		{#snippet footer()}
			<Button type="submit" form="roster-person" disabled={busy}>
				{busy ? 'Saving...' : 'Save changes'}
			</Button>
			<Button type="button" variant="secondary" onclick={() => (editing = false)}>Cancel</Button>
		{/snippet}
	</Sheet>

	<Sheet bind:open={adding} title="Add someone to the Roster">
		<form
			id="roster-add"
			method="POST"
			action="?/add"
			class="stack"
			use:enhance={() => {
				addBusy = true;
				addProblem = null;
				return async ({ update, result }) => {
					await update({ reset: false, invalidateAll: result.type === 'success' });
					if (result.type === 'success') adding = false;
					if (result.type === 'failure') {
						const d = result.data as { field?: string; message?: string };
						addProblem = { field: d.field, message: d.message ?? 'Could not add them.' };
					}
					addBusy = false;
				};
			}}
		>
			{#if addProblem && !addProblem.field}<Notice bad>{addProblem.message}</Notice>{/if}
			<Field
				label="Full name"
				id="ra-name"
				name="name"
				bind:value={nName}
				error={addErr('name')}
				hint="The name on the schedule is made from the first name."
			/>
			<Field
				label="Email"
				id="ra-email"
				name="email"
				type="email"
				bind:value={nEmail}
				error={addErr('email')}
			/>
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
				hint="Leave this off to add them as Not on rota. Phone numbers are added in the Sheet."
			/>
		</form>
		{#snippet footer()}
			<Button type="submit" form="roster-add" disabled={addBusy}>
				{addBusy ? 'Adding...' : 'Add to the Roster'}
			</Button>
			<Button type="button" variant="secondary" onclick={() => (adding = false)}>Cancel</Button>
		{/snippet}
	</Sheet>
{/if}

<style>
	.until {
		display: block;
		white-space: nowrap;
	}
	.line {
		display: block;
		font-size: var(--t-sm);
	}
</style>
