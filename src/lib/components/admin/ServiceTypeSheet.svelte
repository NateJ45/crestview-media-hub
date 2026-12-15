<script lang="ts">
	// One service type's sheet (DESIGN.md "Rota setup"): the words every team shares (name, usual
	// place, livestreamed), then how many each team needs, your own team first. One Save; only
	// what changed is sent, each with what the sheet showed, so someone else's change is never
	// overwritten unseen. Dates already on the rota do not change.
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import {
		Button,
		CountStepper,
		Field,
		FieldGroup,
		Hidden,
		Sheet,
		Switch
	} from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import { expand } from '#lib/motion.js';
	import RepeatFields from './RepeatFields.svelte';
	import {
		ADDED_SERVICE_KEY,
		needOf,
		type Catalog,
		type Job,
		type ServiceKey,
		type ServiceType
	} from '#lib/catalog.js';

	type Team = 'av' | 'creative';

	let {
		open = $bindable(false),
		type,
		catalog,
		canShare,
		mine
	}: {
		open?: boolean;
		/** The service type to change. */
		type: ServiceKey;
		catalog: Catalog;
		canShare: boolean;
		mine: Record<Team, boolean>;
	} = $props();

	const TITLES: Record<Team, string> = { av: 'AV Team', creative: 'Creative' };
	const WHO: Record<Team, string> = { av: 'AV', creative: 'Creative' };
	const teams = $derived(
		(['av', 'creative'] as const).toSorted((a, b) => Number(mine[b]) - Number(mine[a]))
	);
	const jobsOf = (team: Team) => catalog.jobs.filter((j) => j.team === team && !j.retired);
	const counted = () => catalog.jobs.filter((j) => !j.retired && !j.dayWide);
	const savedType = (): ServiceType => catalog.types.find((t) => t.key === type)!;

	interface Values {
		name: string;
		place: string;
		streamed: boolean;
		/** `HH:MM` for a time field; '' for the first two, whose times are in Setup. */
		time: string;
		/** Which Sundays (an added service only). */
		repeat: string;
		counts: Record<string, number>;
	}
	const saved = (): Values => {
		const t = savedType();
		return {
			name: t.name,
			place: t.placeId,
			streamed: t.streamed,
			time: t.time.padStart(t.time ? 5 : 0, '0'),
			repeat: t.repeat ?? 'weekly',
			counts: Object.fromEntries(
				counted().map((j) => [j.key, needOf(catalog.typeJobs, t.key, j.key)])
			)
		};
	};

	// `was` is what the sheet showed when it opened, sent back as what to expect.
	let was = $state<Values>(untrack(saved));
	let draft = $state<Values>(untrack(saved));
	let version = $state(untrack(() => savedType().version));
	let busy = $state(false);
	/** The first Sunday a changed rule counts from. */
	let repeatFrom = $state(untrack(nextSunday));
	const added = $derived(ADDED_SERVICE_KEY.test(type));
	let problem = $state<{ field?: string; message: string } | null>(null);
	const err = (f: string) => (problem?.field === f ? problem.message : null);

	/** The next Sunday, today included, on the church's calendar. */
	function nextSunday(): string {
		const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
		const d = new Date(`${today}T12:00:00Z`);
		d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7));
		return d.toISOString().slice(0, 10);
	}

	function reset() {
		repeatFrom = nextSunday();
		was = saved();
		draft = saved();
		version = savedType().version;
		problem = null;
	}
	$effect.pre(() => {
		if (open) untrack(reset);
	});
	/** After a refusal: expect what the hub holds now, and keep only what this person changed. */
	function rebase() {
		const now = saved();
		if (draft.name === was.name) draft.name = now.name;
		if (draft.place === was.place) draft.place = now.place;
		if (draft.streamed === was.streamed) draft.streamed = now.streamed;
		if (draft.time === was.time) draft.time = now.time;
		if (draft.repeat === was.repeat) draft.repeat = now.repeat;
		for (const [key, n] of Object.entries(now.counts)) {
			if (draft.counts[key] === was.counts[key]) draft.counts[key] = n;
		}
		was = now;
		version = savedType().version;
	}

	const changes = $derived(
		[
			draft.name !== was.name && `Name from ${was.name} to ${draft.name || 'nothing'}.`,
			draft.place !== was.place && 'Usual place changed.',
			draft.time !== was.time && 'Start time changed.',
			draft.repeat !== was.repeat && 'How often changed.',
			draft.streamed !== was.streamed &&
				(draft.streamed ? 'Now livestreamed.' : 'No longer livestreamed.'),
			...catalog.jobs.map(
				(j) =>
					j.key in was.counts &&
					draft.counts[j.key] !== was.counts[j.key] &&
					`${j.name} from ${was.counts[j.key]} to ${draft.counts[j.key]}.`
			)
		].filter((c): c is string => !!c)
	);
</script>

<Sheet
	bind:open
	title="Change {was.name}"
	subtitle="Nobody is emailed."
	side="right"
	size="tall"
	dirty={changes.length > 0}
	note={busy ? 'Saving' : changes.length ? changes.join(' ') : 'Change something first.'}
>
	<form
		id="type-form"
		method="POST"
		action="?/service"
		use:enhance={() => {
			busy = true;
			problem = null;
			return async ({ update, result }) => {
				await update({ reset: false });
				if (result.type === 'success') open = false;
				if (result.type === 'failure') {
					const d = result.data as { field?: string; message?: string };
					problem = { field: d.field, message: d.message ?? 'Could not save.' };
					await invalidateAll();
					rebase();
				}
				busy = false;
			};
		}}
	>
		<Hidden
			fields={{
				key: type,
				version: String(version),
				expected_name: was.name,
				expected_place: was.place,
				expected_streamed: was.streamed ? '1' : '0',
				...(added ? { expected_time: was.time, expected_repeat: was.repeat } : {})
			}}
		/>
		{#if problem && problem.field !== 'name'}<Notice bad>{problem.message}</Notice>{/if}
		<p class="quiet lede">
			Job numbers apply to dates made from now on. Dates already on the rota keep their jobs.
		</p>
		<FieldGroup label="All teams">
			{#if canShare}
				<Field
					label="Name"
					id="type-name"
					name="name"
					maxlength={30}
					bind:value={draft.name}
					error={err('name')}
					hint="Past rotas show the new name too."
				/>
				{#if added}
					<Field label="Starts" id="type-time" name="time" type="time" bind:value={draft.time} />
					<RepeatFields id="type-repeat" start={repeatFrom} bind:rule={draft.repeat} />
					{#if draft.repeat !== was.repeat}
						<div transition:expand>
							<Field
								label="From"
								id="type-repeat-from"
								name="repeatFrom"
								type="date"
								bind:value={repeatFrom}
								hint="Earlier Sundays stay as they are."
							/>
						</div>
					{/if}
				{/if}
				<Field
					label="Usual place"
					id="type-place"
					name="place"
					type="select"
					options={[
						{ value: '', label: 'No place set' },
						...catalog.places
							.filter((p) => !p.retired || p.id === draft.place)
							.map((p) => ({ value: p.id, label: p.name }))
					]}
					bind:value={draft.place}
				/>
				<div class="row">
					<span>Livestreamed</span>
					<Switch box name="streamed" label="Livestreamed" bind:checked={draft.streamed} />
				</div>
			{/if}
		</FieldGroup>
		{#each teams as team (team)}
			<FieldGroup label={TITLES[team]}>
				{#if !mine[team]}<p class="quiet">{WHO[team]} leaders change these.</p>{/if}
				{#each jobsOf(team) as j (j.key)}
					{#if j.dayWide}
						<p class="line">{j.name}: one for the whole Sunday</p>
					{:else}
						<div>
							<div class="row">
								<span>{j.name}</span>
								{#if mine[team]}
									<CountStepper
										label="{j.name} needed"
										name="need_{team}_{j.key}"
										zero="Not on this one"
										bind:value={draft.counts[j.key]}
									/>
									<Hidden fields={{ [`was_${team}_${j.key}`]: String(was.counts[j.key]) }} />
								{:else}
									<span>{draft.counts[j.key] || 'Not on this one'}</span>
								{/if}
							</div>
						</div>
					{/if}
				{:else}
					<p class="quiet">No jobs yet.</p>
				{/each}
			</FieldGroup>
		{/each}
	</form>
	{#if added && canShare}
		<form
			method="POST"
			action="?/serviceState"
			use:enhance={() => {
				busy = true;
				problem = null;
				return async ({ update, result }) => {
					await update({ reset: false });
					if (result.type === 'success') open = false;
					if (result.type === 'failure') {
						const d = result.data as { message?: string };
						problem = { message: d.message ?? 'Could not stop it.' };
					}
					busy = false;
				};
			}}
		>
			<Hidden fields={{ key: type, op: 'stop', name: was.name }} />
			<Button type="submit" variant="secondary" disabled={busy}>Stop this service</Button>
			<p class="quiet">It comes off later Sundays. Past ones keep it.</p>
		</form>
	{/if}
	{#snippet footer()}
		<Button type="button" variant="secondary" onclick={() => (open = false)}>Cancel</Button>
		<Button
			type="submit"
			form="type-form"
			disabled={!changes.length}
			{busy}
			busyLabel="Saving"
			icon="check"
		>
			Save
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
	.line {
		margin: 0;
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.lede {
		margin-bottom: var(--s-4);
	}
</style>
