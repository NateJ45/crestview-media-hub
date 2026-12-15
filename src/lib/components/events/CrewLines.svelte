<script lang="ts" module>
	// "The jobs it needs" in the add and edit sheet (/admin/events): one row per role, a name,
	// how many as a stepper, and a take-off button. "Add a job" picks from the teams' job lists
	// (the same ones Rota setup edits) or adds a role of its own that anyone on the team can
	// take. A row tied to a job says so: only people trained in it can take it themselves.
	// Posted as parallel lists roleId, roleName, roleNeeds, roleJob that `cleanEventInput` reads.
	// A row comes off with an IconButton, never a drag. DESIGN.md "Events rota".
	export type CrewLine = {
		id: string;
		name: string;
		needs: number;
		/** A catalogue job's key, or '' for a role anyone on the team can take. */
		job: string;
		/** People already on it: the number cannot go below this here. */
		on: number;
		/** Keeps a row's fields with it when another is taken off. */
		key: number;
	};

	let serial = 0;
	export const crewLine = (from: Partial<CrewLine> = {}): CrewLine => ({
		id: '',
		name: '',
		needs: 1,
		job: '',
		on: 0,
		...from,
		key: ++serial
	});
</script>

<script lang="ts">
	import RowSelect from '#lib/components/admin/RowSelect.svelte';
	import {
		Badge,
		CountStepper,
		Field,
		FieldGroup,
		Hidden,
		IconButton
	} from '#lib/components/ui/index.js';
	import { catalog, jobName } from '#lib/catalog.js';
	import { MAX_NEEDS, MAX_ROLES } from '#lib/events.js';
	import { TEAM_LABELS, type TeamId } from '#lib/teams.js';
	import { expand } from '#lib/motion.js';

	let {
		lines = $bindable([]),
		team,
		teams,
		onchange
	}: {
		lines: CrewLine[];
		/** The event's team: its jobs are listed first. */
		team: string;
		/** The teams whose jobs this person may add. */
		teams: readonly string[];
		/** A row was added, taken off or counted: the sheet asks before closing. */
		onchange?: () => void;
	} = $props();

	const teamWords = (t: string) => TEAM_LABELS[t as TeamId] ?? t;
	// The jobs not yet listed: this event's team first, then the others, each named by its team.
	const jobOptions = $derived.by(() => {
		const used = new Set(lines.map((l) => l.job));
		const free = catalog().jobs.filter(
			(j) => !j.retired && !used.has(j.key) && teams.includes(j.team)
		);
		return [
			{ value: '', label: 'Add a job or a role' },
			...free.filter((j) => j.team === team).map((j) => ({ value: j.key, label: j.name })),
			...free
				.filter((j) => j.team !== team)
				.map((j) => ({ value: j.key, label: `${j.name} (${teamWords(j.team)})` })),
			// A role of its own is the event's team's.
			...(teams.includes(team) ? [{ value: '+', label: 'Another role, anyone can take it' }] : [])
		];
	});

	function add(value: string) {
		if (!value) return;
		lines = [...lines, value === '+' ? crewLine() : crewLine({ job: value, name: jobName(value) })];
		onchange?.();
	}
</script>

<FieldGroup label="The jobs it needs">
	<p class="quiet">
		Only people trained in a job can take it themselves; you can still put a learner in.
	</p>
	{#each lines as line, i (line.key)}
		<div class="role" transition:expand>
			<Hidden fields={{ roleId: line.id, roleJob: line.job }} />
			<div class="name">
				<Field label="Role" id="role-name-{line.key}" name="roleName" bind:value={line.name} />
			</div>
			<div class="meta">
				<!-- The job is named only when the role's own name does not already say it. -->
				<Badge>
					{!line.job
						? 'Anyone'
						: line.name.trim() === jobName(line.job)
							? 'Trained only'
							: `${jobName(line.job)} trained`}
				</Badge>
				{#if line.on}<span class="quiet">{line.on} on it</span>{/if}
			</div>
			<div class="count">
				<CountStepper
					label="{line.name || `Role ${i + 1}`} needed"
					name="roleNeeds"
					min={Math.max(1, Math.min(line.on, line.needs))}
					max={MAX_NEEDS}
					bind:value={() => line.needs, (v) => ((line.needs = v), onchange?.())}
				/>
				<IconButton
					icon="close"
					label="Take off the role {line.name || i + 1}"
					onclick={() => {
						lines = lines.filter((l) => l !== line);
						onchange?.();
					}}
				/>
			</div>
		</div>
	{/each}
	{#if lines.length < MAX_ROLES && jobOptions.length > 1}
		{#key lines.length}
			<RowSelect value="" wide label="Add a job or a role" options={jobOptions} onpick={add} />
		{/key}
	{/if}
</FieldGroup>

<style>
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.role {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		align-items: center;
	}
	.name {
		flex-basis: 100%;
		min-width: 0;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	.count {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin-left: auto;
	}
</style>
