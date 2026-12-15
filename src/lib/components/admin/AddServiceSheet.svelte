<script lang="ts">
	// "Add a service" (DESIGN.md "Rota setup"): one sheet with what a weekly service is (name,
	// start time, place, livestreamed), the first Sunday it runs, and how many each team needs.
	// Saving opens those jobs on every ordinary Sunday from that date.
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import {
		Button,
		CountStepper,
		Field,
		FieldGroup,
		Sheet,
		Switch
	} from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import type { Catalog } from '#lib/catalog.js';
	import RepeatFields from './RepeatFields.svelte';

	type Team = 'av' | 'creative';

	let {
		open = $bindable(false),
		catalog,
		mine
	}: {
		open?: boolean;
		catalog: Catalog;
		/** Which teams' job numbers this person sets. */
		mine: Record<Team, boolean>;
	} = $props();

	const TITLES: Record<Team, string> = { av: 'AV Team', creative: 'Creative' };
	const teams = $derived((['av', 'creative'] as const).filter((t) => mine[t]));
	const jobsOf = (team: Team) =>
		catalog.jobs.filter((j) => j.team === team && !j.retired && !j.dayWide);

	/** The next Sunday, today included, on the church's calendar. */
	function nextSunday(): string {
		const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
		const d = new Date(`${today}T12:00:00Z`);
		d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7));
		return d.toISOString().slice(0, 10);
	}

	let name = $state('');
	let time = $state('');
	let place = $state('');
	let streamed = $state(false);
	let from = $state(untrack(nextSunday));
	let rule = $state('weekly');
	let counts = $state<Record<string, number>>({});
	let busy = $state(false);
	let problem = $state<{ field?: string; message: string } | null>(null);
	const err = (f: string) => (problem?.field === f ? problem.message : null);

	$effect.pre(() => {
		if (!open) return;
		untrack(() => {
			name = '';
			time = '';
			place = '';
			streamed = false;
			from = nextSunday();
			rule = 'weekly';
			counts = Object.fromEntries(teams.flatMap((t) => jobsOf(t).map((j) => [j.key, 0])));
			problem = null;
		});
	});

	const people = $derived(Object.values(counts).reduce((a, b) => a + b, 0));
	const missing = $derived(
		!name.trim()
			? 'Give it a name.'
			: !time
				? 'Set a start time.'
				: !from
					? 'Pick the first Sunday.'
					: !people
						? 'Give it at least one job.'
						: ''
	);
</script>

<Sheet
	bind:open
	title="Add a service"
	subtitle="A regular Sunday service. Nobody is emailed."
	side="right"
	size="tall"
	dirty={!!(name || time || people)}
	note={busy ? 'Saving' : missing || `${people} ${people === 1 ? 'place' : 'places'} each time.`}
>
	<form
		id="add-service-form"
		method="POST"
		action="?/addService"
		use:enhance={() => {
			busy = true;
			problem = null;
			return async ({ update, result }) => {
				await update({ reset: false });
				if (result.type === 'success') open = false;
				if (result.type === 'failure') {
					const d = result.data as { field?: string; message?: string };
					problem = { field: d.field, message: d.message ?? 'Could not save.' };
				}
				busy = false;
			};
		}}
	>
		{#if problem && problem.field !== 'name'}<Notice bad>{problem.message}</Notice>{/if}
		<FieldGroup label="The service">
			<Field
				label="Name"
				id="new-service-name"
				name="name"
				maxlength={30}
				bind:value={name}
				error={err('name')}
				hint="Like Evening."
			/>
			<Field label="Starts" id="new-service-time" name="time" type="time" bind:value={time} />
			<Field
				label="Usual place"
				id="new-service-place"
				name="place"
				type="select"
				options={[
					{ value: '', label: 'No place set' },
					...catalog.places.filter((p) => !p.retired).map((p) => ({ value: p.id, label: p.name }))
				]}
				bind:value={place}
			/>
			<div class="row">
				<span>Livestreamed</span>
				<Switch box name="streamed" label="Livestreamed" bind:checked={streamed} />
			</div>
			<Field
				label="First Sunday"
				id="new-service-from"
				name="from"
				type="date"
				bind:value={from}
				hint="Earlier Sundays stay as they are. For another day, like every Wednesday, add a special service that repeats."
			/>
			<RepeatFields id="new-service-repeat" start={from} bind:rule />
		</FieldGroup>
		{#each teams as team (team)}
			<FieldGroup label={TITLES[team]}>
				{#each jobsOf(team) as j (j.key)}
					<div class="row">
						<span>{j.name}</span>
						<CountStepper
							label="{j.name} needed"
							name="need_{team}_{j.key}"
							zero="Not on this one"
							bind:value={counts[j.key]}
						/>
					</div>
				{:else}
					<p class="quiet">No jobs yet.</p>
				{/each}
			</FieldGroup>
		{/each}
	</form>
	{#snippet footer()}
		<Button type="button" variant="secondary" onclick={() => (open = false)}>Cancel</Button>
		<Button
			type="submit"
			form="add-service-form"
			disabled={!!missing}
			{busy}
			busyLabel="Saving"
			icon="check"
		>
			Add it
		</Button>
	{/snippet}
</Sheet>

<style>
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-4);
		min-height: var(--icon-btn);
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
