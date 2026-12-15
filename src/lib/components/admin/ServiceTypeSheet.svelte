<script lang="ts">
	// One service type's sheet (DESIGN.md "Rota setup"): the words every team shares (name, time,
	// usual place, livestreamed), then how many each team needs, your own team first. One Save;
	// only what changed is sent, each with what the sheet showed, so someone else's change is never
	// overwritten unseen. A new time, place or number asks "This date only" or "This and every
	// later one", never "all": past dates do not change. Dates with their own are listed below.
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import {
		Button,
		ChoiceRows,
		CountStepper,
		Field,
		FieldGroup,
		Hidden,
		Sheet,
		Switch
	} from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import { expand } from '#lib/motion.js';
	import BandCounts from './BandCounts.svelte';
	import RepeatFields from './RepeatFields.svelte';
	import { bandNumbersOf, usualBandNeed } from '#lib/band.js';
	import {
		changedJobs,
		changedOn,
		openSeatsOf,
		reshape,
		typeOnDate,
		type DatedRow
	} from '#lib/date-changes.js';
	import type { Setup } from '#lib/rota-types.js';
	import { dayDate, serviceTime, timeWords } from '#lib/team.js';
	import {
		ADDED_SERVICE_KEY,
		needOn,
		serviceIdOf,
		valueOn,
		type Catalog,
		type Job,
		type ServiceKey,
		type ServiceType
	} from '#lib/catalog.js';

	type Team = 'av' | 'creative' | 'worship';

	let {
		open = $bindable(false),
		type,
		catalog,
		canShare,
		mine,
		setup,
		coming,
		bandWords = {}
	}: {
		open?: boolean;
		/** The service type to change. */
		type: ServiceKey;
		catalog: Catalog;
		canShare: boolean;
		mine: Record<Team, boolean>;
		/** For the first two services' times. */
		setup: Setup;
		/** The ordinary dates on the rota from today, each with its seats. */
		coming: DatedRow[];
		/** The band's usual call time and rehearsal words, by service type. */
		bandWords?: Record<string, { callTime: string; rehearsal: string }>;
	} = $props();

	const TITLES: Record<Team, string> = {
		av: 'AV Team',
		creative: 'Creative',
		worship: 'Worship team'
	};
	const WHO: Record<Team, string> = { av: 'AV', creative: 'Creative', worship: 'Worship' };
	const teams = $derived(
		(['av', 'creative', 'worship'] as const).toSorted((a, b) => Number(mine[b]) - Number(mine[a]))
	);
	const jobsOf = (team: 'av' | 'creative') =>
		catalog.jobs.filter((j) => j.team === team && !j.retired);
	const bandJobs = $derived((catalog.bandJobs ?? []).filter((j) => !j.retired));
	const counted = () => catalog.jobs.filter((j) => !j.retired && !j.dayWide);
	const everyJob = $derived([...catalog.jobs, ...(catalog.bandJobs ?? [])]);
	const numbers = $derived(bandNumbersOf(catalog));
	const savedType = (): ServiceType => catalog.types.find((t) => t.key === type)!;

	interface Values {
		name: string;
		place: string;
		streamed: boolean;
		/** `HH:MM` for a time field: what is usual on the next Sunday. */
		time: string;
		/** Which Sundays (an added service only). */
		repeat: string;
		counts: Record<string, number>;
		/** The band only: which seats are nice to have. */
		optional: Record<string, boolean>;
		words: { callTime: string; rehearsal: string };
	}
	/** A stored time ("9:00", "12:30", "17:00") as a time field's `HH:MM`; hours before 7 are pm. */
	const clock = (time: string | null | undefined) => {
		const m = /^(\d{1,2}):(\d{2})$/.exec(time ?? '');
		if (!m) return '';
		const h = Number(m[1]) < 7 ? Number(m[1]) + 12 : Number(m[1]);
		return `${String(h).padStart(2, '0')}:${m[2]}`;
	};
	const saved = (): Values => {
		const t = savedType();
		const next = nextSunday();
		return {
			name: t.name,
			place: valueOn(catalog, t.key, 'place', next) ?? t.placeId,
			streamed: t.streamed,
			time: clock(serviceTime(setup, serviceIdOf(t.key), next) || t.time),
			repeat: t.repeat ?? 'weekly',
			counts: Object.fromEntries([
				...counted().map((j) => [j.key, needOn(catalog, t.key, j.key, next)]),
				...bandJobs.map((j) => [j.key, usualBandNeed(numbers, t.key, j.key, next)])
			]),
			optional: Object.fromEntries(
				bandJobs.map((j) => [
					j.key,
					(catalog.bandTypeJobs ?? []).some(
						(x) => x.type === t.key && x.job === j.key && x.optional
					)
				])
			),
			words: {
				// An added service had the special services' words before it had its own.
				...(bandWords[t.key] ??
					(ADDED_SERVICE_KEY.test(t.key) ? bandWords.special : undefined) ?? {
						callTime: '',
						rehearsal: ''
					})
			}
		};
	};

	// `was` is what the sheet showed when it opened, sent back as what to expect.
	let was = $state<Values>(untrack(saved));
	let draft = $state<Values>(untrack(saved));
	let version = $state(untrack(() => savedType().version));
	let busy = $state(false);
	/** Which dates a new time, place or number is for. */
	let scope = $state<'date' | 'later'>('date');
	let date = $state(untrack(nextSunday));
	let includeChanged = $state(false);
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
		scope = 'date';
		date = nextSunday();
		includeChanged = false;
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
		for (const [key, on] of Object.entries(now.optional)) {
			if (draft.optional[key] === was.optional[key]) draft.optional[key] = on;
		}
		for (const key of ['callTime', 'rehearsal'] as const) {
			if (draft.words[key] === was.words[key]) draft.words[key] = now.words[key];
		}
		was = now;
		version = savedType().version;
	}

	const changes = $derived(
		[
			draft.name !== was.name && `Name from ${was.name} to ${draft.name || 'nothing'}.`,
			draft.place !== was.place && 'Place changed.',
			draft.time !== was.time && 'Start time changed.',
			draft.repeat !== was.repeat && 'How often changed.',
			draft.streamed !== was.streamed &&
				(draft.streamed ? 'Now livestreamed.' : 'No longer livestreamed.'),
			...everyJob.map(
				(j) =>
					j.key in was.counts &&
					draft.counts[j.key] !== was.counts[j.key] &&
					`${j.name} from ${was.counts[j.key]} to ${draft.counts[j.key]}.`
			),
			...bandJobs.map(
				(j) =>
					draft.optional[j.key] !== was.optional[j.key] &&
					(draft.optional[j.key] ? `${j.name} is nice to have.` : `${j.name} is needed.`)
			),
			draft.words.callTime !== was.words.callTime && 'Usual call time changed.',
			draft.words.rehearsal !== was.words.rehearsal && 'Usual rehearsal changed.'
		].filter((c): c is string => !!c)
	);

	const jobChanges = $derived(
		[...counted(), ...bandJobs].filter(
			(j) => j.key in was.counts && draft.counts[j.key] !== was.counts[j.key]
		)
	);
	const whenChanged = $derived(draft.time !== was.time || draft.place !== was.place);
	const asks = $derived(whenChanged || jobChanges.length > 0);

	/** The Sundays a change can start on: the ones on the rota. */
	const sundays = $derived(
		[...new Set(coming.map((r) => r.date))].filter(
			(d) => new Date(`${d}T12:00:00Z`).getUTCDay() === 0
		)
	);
	const reached = $derived(
		coming.filter(
			(r) => (scope === 'date' ? r.date === date : r.date >= date) && typeOnDate(r, type)
		)
	);
	/** Later dates with their own value of something being changed. */
	const ownDates = $derived(
		scope === 'date'
			? []
			: reached.filter(
					(r) =>
						jobChanges.some(
							(j) => openSeatsOf(r, type, j.key).length !== needOn(catalog, type, j.key, r.date)
						) ||
						(catalog.bandDated ?? []).some(
							(x) => x.type === type && x.date === r.date && jobChanges.some((j) => j.key === x.job)
						) ||
						(catalog.dated ?? []).some(
							(x) =>
								x.type === type &&
								x.date === r.date &&
								(x.field === 'time' ? draft.time !== was.time : draft.place !== was.place)
						)
				)
	);
	/** Who stays on although a number is going down, so nobody is surprised. */
	const staying = $derived(
		jobChanges.flatMap((j) => {
			const dates = reached.filter(
				(r) =>
					(includeChanged || !ownDates.includes(r)) &&
					reshape(r, type, j.key, draft.counts[j.key]).stay.length
			);
			if (!dates.length) return [];
			const some = dates.slice(0, 3).map((r) => dayDate(r.date));
			const more = dates.length > 3 ? ` and ${dates.length - 3} more` : '';
			return [`${j.name}: people stay on for ${some.join(', ')}${more}. Take them off yourself.`];
		})
	);

	const placeWords = (id: string) =>
		catalog.places.find((p) => p.id === id)?.name ?? 'no place set';
	/** The coming dates with a time, place or number of their own on this service. */
	const changedDates = $derived(
		coming.flatMap((r) => {
			const d = changedOn(catalog, r).find((x) => x.type === type) ?? { own: [], jobs: [] };
			const band = (catalog.bandDated ?? [])
				.filter((x) => x.type === type && x.date === r.date)
				.map(
					(x) =>
						`${everyJob.find((j) => j.key === x.job)?.name} ${x.need}, usually ${usualBandNeed(numbers, type, x.job, r.date)}`
				);
			if (!d.own.length && !d.jobs.length && !band.length) return [];
			const words = [
				...d.own.map((x) =>
					x.field === 'time' ? `Starts ${timeWords(x.value)}` : `In ${placeWords(x.value)}`
				),
				...changedJobs(catalog, type, r).map(
					(x) => `${catalog.jobs.find((j) => j.key === x.job)?.name} ${x.count}, usually ${x.usual}`
				),
				...band
			];
			return [{ date: r.date, words: words.join(' · ') }];
		})
	);
	const scopeChoices = [
		{ value: 'date', label: 'This date only' },
		{ value: 'later', label: 'This and every later one' }
	];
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
				expected_time: was.time,
				...(added ? { expected_repeat: was.repeat } : {}),
				...(asks ? { scope, date, ...(includeChanged ? { includeChanged: 'on' } : {}) } : {})
			}}
		/>
		{#if problem && problem.field !== 'name'}<Notice bad>{problem.message}</Notice>{/if}
		<p class="quiet lede">
			A new time, place or number asks which dates it is for. Past dates never change.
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
				<Field label="Starts" id="type-time" name="time" type="time" bind:value={draft.time} />
				{#if added}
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
				{#if team === 'worship'}
					<BandCounts
						jobs={bandJobs}
						bind:counts={draft.counts}
						bind:optional={draft.optional}
						bind:words={draft.words}
						{was}
						mine={mine.worship}
					/>
				{/if}
				{#each team === 'worship' ? [] : jobsOf(team) as j (j.key)}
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
					{#if team !== 'worship'}<p class="quiet">No jobs yet.</p>{/if}
				{/each}
			</FieldGroup>
		{/each}
		{#if asks}
			<div class="part" transition:expand>
				<FieldGroup label="Which dates?">
					<ChoiceRows
						legend="Which dates the change is for"
						choices={scopeChoices}
						value={scope}
						onpick={(v) => (scope = v as 'date' | 'later')}
					/>
					<Field
						label={scope === 'date' ? 'Date' : 'From'}
						id="type-scope-date"
						type="select"
						options={sundays.map((d) => ({ value: d, label: dayDate(d) }))}
						bind:value={date}
					/>
					<p class="quiet" role="status">
						{reached.length === 1 ? '1 date' : `${reached.length} dates`} on the rota.
						{#if ownDates.length}
							{ownDates.length === 1 ? '1 was' : `${ownDates.length} were`} changed on its own and
							{includeChanged ? 'will change too' : 'stays as it is'}.
						{/if}
					</p>
					{#if ownDates.length}
						<div class="row" transition:expand>
							<span>Change those too</span>
							<Switch box label="Change those too" bind:checked={includeChanged} />
						</div>
					{/if}
					{#each staying as line (line)}<p class="quiet">{line}</p>{/each}
				</FieldGroup>
			</div>
		{/if}
	</form>
	{#if changedDates.length}
		<div class="part">
			<FieldGroup label="Dates with their own">
				{#each changedDates.slice(0, 8) as d (d.date)}
					<form
						method="POST"
						action="?/putBack"
						class="row"
						use:enhance={() => {
							busy = true;
							problem = null;
							return async ({ update, result }) => {
								await update({ reset: false });
								if (result.type === 'failure') {
									const f = result.data as { message?: string };
									problem = { message: f.message ?? 'Could not put it back.' };
								}
								rebase();
								busy = false;
							};
						}}
					>
						<Hidden fields={{ key: type, date: d.date }} />
						<span class="own">
							<strong>{dayDate(d.date)}</strong>
							<span class="quiet">{d.words}</span>
						</span>
						<Button type="submit" variant="secondary" size="sm" disabled={busy}>Put back</Button>
					</form>
				{:else}
					<p class="quiet">None.</p>
				{/each}
				{#if changedDates.length > 8}
					<p class="quiet">And {changedDates.length - 8} more later.</p>
				{/if}
			</FieldGroup>
		</div>
	{/if}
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
	/* A group in a wrapper of its own: the same rule and room a second `FieldGroup` gets. */
	.part {
		margin-top: var(--s-6);
		padding-top: var(--s-5);
		border-top: 1px solid var(--ln);
	}
	.own {
		display: flex;
		flex-direction: column;
		flex: 1 1 0;
		min-width: 0;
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
