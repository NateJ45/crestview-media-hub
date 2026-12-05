<script lang="ts">
	// Rota setup as a settings page (DESIGN.md "Rota setup"): each group says what the Sheet's
	// Setup tab holds now, in words, and an Edit button opens the one record form in a side sheet.
	// Nothing writes on a keystroke: one Save, only changed fields are sent, each with `expected`,
	// so a change made in the Sheet meanwhile is refused beside its field, never overwritten. Who
	// the leaders are stays in the Sheet (it decides who may sign in), so that group is read only.
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import {
		Button,
		Card,
		EmptyState,
		Field,
		FieldGroup,
		FieldRow,
		Hidden,
		SettingRow,
		SettingsGroup,
		Sheet
	} from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import { splitCoordinators } from '#lib/coordinators.js';
	import { SETUP_KEYS } from '#lib/roster-edit.js';
	import type { Setup, SetupKey } from '#lib/rota-types.js';

	let {
		setup,
		canEdit,
		flash,
		swapWords,
		adding = $bindable(false)
	}: {
		setup: Setup | null;
		canEdit: boolean;
		flash: { ok?: boolean; message?: string } | null;
		/** The swap date in the church's words ("Sun, Nov 29"), '' when none is set. */
		swapWords: string;
		/** The "Add a special service" sheet, opened from the page header. */
		adding?: boolean;
	} = $props();

	// What the Sheet holds, as the form's fields.
	const base = $derived<Record<SetupKey, string>>({
		service1Name: setup?.services[0]?.name ?? '',
		service1Before: setup?.services[0]?.before ?? '',
		service1After: setup?.services[0]?.after ?? '',
		service2Name: setup?.services[1]?.name ?? '',
		service2Before: setup?.services[1]?.before ?? '',
		service2After: setup?.services[1]?.after ?? '',
		swapDate: setup?.swapDate ?? ''
	});
	// Start from the Sheet's copy: bind:value on an undefined field throws (props_invalid_value).
	let vals = $state<Record<SetupKey, string>>(untrack(() => ({ ...base })));
	// Sent back as `expected`: a change made in the Sheet meanwhile is refused, never overwritten.
	let was = $state<Record<SetupKey, string>>(untrack(() => ({ ...base })));
	const changed = $derived(SETUP_KEYS.filter((k) => vals[k] !== undefined && vals[k] !== was[k]));
	// Follow the Sheet's copy only while nothing here is being edited.
	$effect(() => {
		const latest = base;
		untrack(() => {
			if (!changed.length) {
				vals = { ...latest };
				was = { ...latest };
			}
		});
	});

	const WORDS: Record<SetupKey, string> = {
		service1Name: 'First service name',
		service1Before: 'First service before the swap',
		service1After: 'First service after the swap',
		service2Name: 'Second service name',
		service2Before: 'Second service before the swap',
		service2After: 'Second service after the swap',
		swapDate: 'Swap date'
	};

	let editing = $state(false);
	let busy = $state(false);
	let problem = $state<{ field?: string; message: string } | null>(null);
	const err = (k: SetupKey) => (problem?.field === k ? problem.message : null);
	const note = $derived(
		busy
			? 'Saving'
			: changed.length
				? `Changed: ${changed.map((k) => WORDS[k]).join(', ')}.`
				: 'Change something first.'
	);
	function cancelEdit() {
		vals = { ...was };
		problem = null;
		editing = false;
	}

	const names = $derived(setup?.services.map((s) => s.name) ?? []);
	let sBusy = $state(false);
	let sDate = $state('');
	let sName = $state('');
	let sTimes = $state('');
	let sService = $state('0');
	let sProblem = $state<{ field?: string; message: string } | null>(null);
	const sErr = (f: string) => (sProblem?.field === f ? sProblem.message : null);
	const sReady = $derived(!!(sDate && sName.trim()));

	const leaders = $derived(splitCoordinators(setup?.coordinators));
	const timesOf = (s: { before: string; after: string }) =>
		s.before === s.after || !s.after
			? `${s.before || 'No time set'}, before and after the swap.`
			: `${s.before || 'No time'} before the swap, ${s.after} after it.`;
</script>

{#if flash?.ok && flash.message}
	<Notice>{flash.message} The page catches up with the Sheet in a few seconds.</Notice>
{/if}

{#if !setup}
	<Card>
		<EmptyState title="No rota copy yet" icon="clock" kind="first">
			Service times and special services appear here after the first sync from the Sheet.
		</EmptyState>
	</Card>
{:else}
	<div class="dash">
		<div class="s-6 m-12 col">
			<SettingsGroup
				id="services"
				title="Sunday services"
				sem="services"
				tour="setup-services"
				help="The names and times every Sunday on the Schedule uses."
			>
				{#snippet action()}
					{#if canEdit}
						<Button variant="secondary" size="sm" icon="edit" onclick={() => (editing = true)}>
							Edit
						</Button>
					{/if}
				{/snippet}
				{#each setup.services as s, i (i)}
					<SettingRow label={s.name || 'No name yet'} hint={timesOf(s)} inline>
						<span class="quiet">{i === 0 ? 'First service' : 'Second service'}</span>
					</SettingRow>
				{/each}
			</SettingsGroup>

			<SettingsGroup
				id="swap"
				title="Swap date"
				sem="swap-date"
				tour="setup-swap"
				help="The Sunday the two services trade times."
			>
				{#snippet action()}
					{#if canEdit}
						<Button variant="secondary" size="sm" icon="edit" onclick={() => (editing = true)}>
							Edit
						</Button>
					{/if}
				{/snippet}
				<SettingRow
					label={swapWords || 'None set'}
					hint={swapWords
						? 'From this Sunday each service moves to its "after the swap" time.'
						: 'With no date, every Sunday uses the "before the swap" times.'}
				/>
			</SettingsGroup>
		</div>

		<div class="s-6 m-12 col">
			<SettingsGroup
				id="specials"
				title="Special services"
				sem="specials"
				tour="setup-specials"
				state={setup.specials.length ? String(setup.specials.length) : undefined}
				help="Christmas Eve, Easter and the like. Each one gets its own row on the Schedule."
				pad={setup.specials.length ? 'rows' : 'body'}
			>
				{#each setup.specials as s (`${s.service}${s.when}${s.times}`)}
					<SettingRow label={s.service} hint={s.times || 'No time given'} inline>
						<span class="when">{s.when}</span>
					</SettingRow>
				{:else}
					<EmptyState title="No special services yet" icon="calendar" kind="first">
						{#if canEdit}
							Add one and it shows on the Schedule with its jobs open.
						{:else}
							A leader adds these here or in the Setup tab of the Sheet.
						{/if}
						{#snippet action()}
							{#if canEdit}
								<Button variant="secondary" icon="plus" onclick={() => (adding = true)}>
									Add a special service
								</Button>
							{/if}
						{/snippet}
					</EmptyState>
				{/each}
			</SettingsGroup>

			<SettingsGroup
				id="leaders"
				title="AV leaders"
				sem="coordinators"
				tour="setup-coordinators"
				state={leaders.length ? String(leaders.length) : undefined}
				help="Who can change the Schedule from the hub. Changed in the Setup tab of the Sheet, never here."
				pad={leaders.length ? 'rows' : 'body'}
			>
				{#each leaders as name (name)}
					<SettingRow label={name} inline>
						<span class="quiet">Leader</span>
					</SettingRow>
				{:else}
					<p class="quiet">Nobody is named in the Setup tab yet.</p>
				{/each}
			</SettingsGroup>
		</div>
	</div>

	{#if canEdit}
		<Sheet
			bind:open={editing}
			title="Edit services and swap date"
			subtitle="Saved to the Setup tab of the Sheet. Nobody is emailed."
			side="right"
			size="tall"
			dirty={changed.length > 0}
			{note}
		>
			<form
				id="su-form"
				method="POST"
				action="?/setup"
				use:enhance={() => {
					busy = true;
					problem = null;
					return async ({ update, result }) => {
						await update({ reset: false });
						if (result.type === 'success') {
							was = { ...vals };
							editing = false;
						}
						if (result.type === 'failure') {
							const d = result.data as { field?: string; message?: string; current?: string };
							problem = { field: d.field, message: d.message ?? 'Could not save.' };
							// "Save again to replace theirs": the next save expects what the Sheet holds now.
							if (d.field && d.current !== undefined) was[d.field as SetupKey] = d.current;
						}
						busy = false;
					};
				}}
			>
				<Hidden
					fields={Object.fromEntries(SETUP_KEYS.map((k) => ['expected_' + k, was[k] ?? '']))}
				/>
				{#if problem && !problem.field}<Notice bad>{problem.message}</Notice>{/if}
				<FieldGroup
					label="First service"
					hint="Times like 9:30 or 11:00 am. A name people on the Roster still serve under cannot be changed until they are moved."
				>
					<Field
						label="Name"
						id="su-name1"
						name="service1Name"
						bind:value={vals.service1Name}
						error={err('service1Name')}
					/>
					<FieldRow>
						<Field
							label="Before the swap"
							id="su-b1"
							name="service1Before"
							bind:value={vals.service1Before}
							error={err('service1Before')}
						/>
						<Field
							label="After the swap"
							id="su-a1"
							name="service1After"
							bind:value={vals.service1After}
							error={err('service1After')}
						/>
					</FieldRow>
				</FieldGroup>
				<FieldGroup label="Second service">
					<Field
						label="Name"
						id="su-name2"
						name="service2Name"
						bind:value={vals.service2Name}
						error={err('service2Name')}
					/>
					<FieldRow>
						<Field
							label="Before the swap"
							id="su-b2"
							name="service2Before"
							bind:value={vals.service2Before}
							error={err('service2Before')}
						/>
						<Field
							label="After the swap"
							id="su-a2"
							name="service2After"
							bind:value={vals.service2After}
							error={err('service2After')}
						/>
					</FieldRow>
				</FieldGroup>
				<FieldGroup label="The swap">
					<Field
						label="Swap date"
						id="su-swap"
						name="swapDate"
						type="date"
						bind:value={vals.swapDate}
						error={err('swapDate')}
						hint="The Sunday the two services trade times."
					/>
				</FieldGroup>
			</form>
			{#snippet footer()}
				<Button type="button" variant="secondary" onclick={cancelEdit}>Cancel</Button>
				<Button
					type="submit"
					form="su-form"
					disabled={!changed.length}
					{busy}
					busyLabel="Saving"
					icon="check"
				>
					Save to the Sheet
				</Button>
			{/snippet}
		</Sheet>

		<Sheet
			bind:open={adding}
			title="Add a special service"
			subtitle="Adds a row to the Schedule in the Sheet, with its jobs open. Nobody is emailed."
			side="right"
			size="tall"
			dirty={!!(sDate || sName || sTimes)}
			note={sBusy
				? 'Adding'
				: sReady
					? 'It appears on the Schedule in a few seconds.'
					: 'Pick a day and give it a name.'}
		>
			<form
				id="sp-form"
				method="POST"
				action="?/special"
				use:enhance={() => {
					sBusy = true;
					sProblem = null;
					return async ({ update, result }) => {
						await update({ reset: false });
						if (result.type === 'success') {
							sDate = sName = sTimes = '';
							adding = false;
						}
						if (result.type === 'failure') {
							const d = result.data as { field?: string; message?: string };
							sProblem = { field: d.field, message: d.message ?? 'Could not add it.' };
						}
						sBusy = false;
					};
				}}
			>
				{#if sProblem && !sProblem.field}<Notice bad>{sProblem.message}</Notice>{/if}
				<FieldGroup label="The service">
					<Field
						label="Name"
						id="sp-name"
						name="name"
						bind:value={sName}
						error={sErr('name')}
						hint="Like Christmas Eve."
					/>
					<Field
						label="Day"
						id="sp-date"
						name="date"
						type="date"
						bind:value={sDate}
						error={sErr('date')}
					/>
					<Field
						label="Times"
						id="sp-times"
						name="times"
						optional
						bind:value={sTimes}
						error={sErr('times')}
						hint="Like 7:00 pm, or 5:00 pm, 7:00 pm for two services. A Sunday needs one."
					/>
				</FieldGroup>
				<FieldGroup label="On the rota">
					<Field
						label="Whose jobs are open"
						id="sp-service"
						name="service"
						type="select"
						options={names.map((n, i) => ({ value: String(i), label: n }))}
						bind:value={sService}
						hint="The special service uses this service's jobs and checklists."
					/>
				</FieldGroup>
			</form>
			{#snippet footer()}
				<Button type="button" variant="secondary" onclick={() => (adding = false)}>Cancel</Button>
				<Button
					type="submit"
					form="sp-form"
					disabled={!sReady}
					busy={sBusy}
					busyLabel="Adding"
					icon="plus"
				>
					{sName.trim() ? `Add ${sName.trim()}` : 'Add to the Schedule'}
				</Button>
			{/snippet}
		</Sheet>
	{/if}
{/if}

<style>
	.col {
		display: grid;
		gap: var(--s-6);
		align-content: start;
		min-width: 0;
	}
	.quiet,
	.when {
		color: var(--ink2);
		font-size: var(--t-sm);
		white-space: nowrap;
	}
	.when {
		color: var(--ink);
		font-weight: var(--w-medium);
		font-variant-numeric: tabular-nums;
	}
</style>
