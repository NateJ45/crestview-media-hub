<script lang="ts">
	// Rota setup as a settings page (DESIGN.md "Rota setup"): each group says what the Sheet's
	// Setup tab holds now, in words, and an Edit button opens the one record form in a side sheet.
	// Nothing writes on a keystroke: one Save, only changed fields are sent, each with `expected`,
	// so a change made in the Sheet meanwhile is refused beside its field, never overwritten. Who
	// the leaders are stays in the Sheet (it decides who may sign in), so that group is read only.
	import { byServiceTime } from '#lib/service-sort.js';
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { expand } from '#lib/motion.js';
	import {
		Button,
		Card,
		CountStepper,
		EmptyState,
		Field,
		FieldGroup,
		FieldRow,
		Hidden,
		SettingRow,
		ListRow,
		SettingsGroup,
		Sheet,
		SplitList,
		SplitRow
	} from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import BandSpecialSheet from './BandSpecialSheet.svelte';
	import { splitCoordinators } from '#lib/coordinators.js';
	import { SETUP_KEYS } from '#lib/roster-edit.js';
	import type { Setup, SetupKey } from '#lib/rota-types.js';
	import { serviceName, type Catalog } from '#lib/catalog.js';
	import ServicesPlaces from './ServicesPlaces.svelte';
	import Repeats from './Repeats.svelte';
	import type { RepeatView } from '#lib/server/repeats.js';
	import type { DatedRow } from '#lib/date-changes.js';

	let {
		setup,
		catalog,
		canEdit,
		canShare,
		mine,
		bandWords = {},
		repeats = [],
		coming = [],
		flash,
		swapWords
	}: {
		setup: Setup | null;
		catalog: Catalog;
		/** Times and the swap date (setup.edit). */
		canEdit: boolean;
		/** Services, places and special services (services.edit). */
		canShare: boolean;
		/** Which teams' job numbers this person changes (jobs.av, jobs.creative). */
		mine: Record<'av' | 'creative' | 'worship', boolean>;
		/** The band's usual call time and rehearsal words, by service type. */
		bandWords?: Record<string, { callTime: string; rehearsal: string }>;
		/** The repeating special services still running. */
		repeats?: RepeatView[];
		/** The ordinary dates on the rota from today, each with its seats (services.edit). */
		coming?: DatedRow[];
		flash: { ok?: boolean; message?: string } | null;
		/** The swap date in the church's words ("Sun, Nov 29"), '' when none is set. */
		swapWords: string;
	} = $props();

	// What the Sheet holds, as the form's fields.
	const base = $derived<Record<SetupKey, string>>({
		service1Before: setup?.services[0]?.before ?? '',
		service1After: setup?.services[0]?.after ?? '',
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

	// The two services' time fields, the earlier service first. The names say which one is which.
	const timed = $derived(
		(
			[
				{ n: 1, before: 'service1Before', after: 'service1After' },
				{ n: 2, before: 'service2Before', after: 'service2After' }
			] as const
		)
			.map((t) => {
				const s = setup?.services[t.n - 1];
				return { ...t, id: s?.key ?? s?.name ?? '', name: s?.name ?? `Service ${t.n}` };
			})
			.toSorted((a, b) => byServiceTime(undefined, setup)(a.id, b.id))
	);

	const WORDS: Record<SetupKey, string> = {
		service1Before: 'First service before the swap',
		service1After: 'First service after the swap',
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

	let bandOpen = $state(false);
	const leaders = $derived(splitCoordinators(setup?.coordinators));
	const timesOf = (s: { before: string; after: string }) =>
		s.before === s.after || !s.after
			? `${s.before || 'No time set'}, before and after the swap.`
			: `${s.before || 'No time'} before the swap, ${s.after} after it.`;
</script>

{#if flash?.ok && flash.message}
	<Notice>{flash.message} The page catches up in a few seconds.</Notice>
{/if}

{#if !setup}
	<Card>
		<EmptyState title="No rota copy yet" icon="clock" kind="first">
			Service times and special services appear here once the rota has them.
		</EmptyState>
	</Card>
{:else}
	<div class="dash">
		<div class="s-6 m-12 col">
			<ServicesPlaces
				{setup}
				{catalog}
				{canShare}
				{mine}
				{bandWords}
				{coming}
				canTimes={canEdit}
				ontimes={() => (editing = true)}
			/>

			<SettingsGroup id="swap" title="Swap date" sem="swap-date" tour="setup-swap">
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
			<SettingsGroup id="jobs" title="Jobs" sem="by-job">
				<ul class="ui-list">
					{#each [{ team: 'av', title: 'AV Team' }, { team: 'creative', title: 'Creative' }, { team: 'worship', title: 'Worship team' }] as t (t.team)}
						{@const n =
							t.team === 'worship'
								? (catalog.bandJobs ?? []).filter((j) => !j.retired).length
								: catalog.jobs.filter((j) => j.team === t.team && !j.retired).length}
						<ListRow
							title={t.title}
							meta="{n} {n === 1 ? 'job' : 'jobs'}"
							href="/admin/setup?show=jobs"
						/>
					{/each}
				</ul>
			</SettingsGroup>

			<SettingsGroup
				id="specials"
				title="Special services"
				sem="specials"
				tour="setup-specials"
				state={setup.specials.length + repeats.length
					? String(setup.specials.length + repeats.length)
					: undefined}
				pad={setup.specials.length || repeats.length ? 'rows' : 'body'}
			>
				{#snippet action()}
					{#if mine.worship}
						<Button variant="secondary" size="sm" icon="edit" onclick={() => (bandOpen = true)}>
							Band
						</Button>
					{/if}
				{/snippet}
				{#if repeats.length}<Repeats {repeats} {canShare} />{/if}
				{#if setup.specials.length}
					<SplitList flush label="Special services">
						{#each setup.specials as s (`${s.service}${s.when}${s.times}`)}
							<SplitRow term={s.when} sub={serviceName(s.service)}>
								{s.times || 'No time given'}
							</SplitRow>
						{/each}
					</SplitList>
				{:else if !repeats.length}
					<EmptyState title="No special services yet" icon="calendar" kind="first">
						{#if canShare}
							Add one and it shows on the Schedule with its jobs open.
						{:else}
							A leader adds these here.
						{/if}
						{#snippet action()}
							{#if canShare}
								<Button variant="secondary" icon="plus" href="/my/schedule?add=1">
									Add a service
								</Button>
							{/if}
						{/snippet}
					</EmptyState>
				{/if}
			</SettingsGroup>

			<SettingsGroup
				id="leaders"
				title="AV leaders"
				sem="coordinators"
				tour="setup-coordinators"
				state={leaders.length ? String(leaders.length) : undefined}
				help="Who can change the Schedule from the hub. An admin changes this list."
				pad={leaders.length ? 'rows' : 'body'}
			>
				{#if leaders.length}
					<SplitList flush label="AV leaders">
						<SplitRow term="Leaders">{leaders.join(', ')}</SplitRow>
					</SplitList>
				{:else}
					<p class="quiet">No AV leaders yet. An admin adds them on Roles.</p>
				{/if}
			</SettingsGroup>
		</div>
	</div>

	{#if mine.worship}
		<BandSpecialSheet bind:open={bandOpen} {catalog} words={bandWords.special} />
	{/if}

	{#if canEdit}
		<Sheet
			bind:open={editing}
			title="Edit times and swap date"
			subtitle="Nobody is emailed."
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
				{#each timed as t, at (t.n)}
					<FieldGroup label={t.name} hint={at === 0 ? 'Times like 9:30 or 11:00 am.' : undefined}>
						<FieldRow>
							<Field
								label="Before the swap"
								id="su-b{t.n}"
								name={t.before}
								bind:value={vals[t.before]}
								error={err(t.before)}
							/>
							<Field
								label="After the swap"
								id="su-a{t.n}"
								name={t.after}
								bind:value={vals[t.after]}
								error={err(t.after)}
							/>
						</FieldRow>
					</FieldGroup>
				{/each}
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
					Save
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
</style>
