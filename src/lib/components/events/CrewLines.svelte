<script lang="ts" module>
	// "The crew it needs" in the add and edit sheet (/admin/events): one line per role (name, how
	// many, optional Training tab job), posted as parallel lists roleId, roleName, roleNeeds,
	// roleJob that `cleanEventInput` reads. Four across, the role full width under 520px; a line
	// comes off with an IconButton, never a drag. DESIGN.md "Events rota".
	export type CrewLine = { id: string; name: string; needs: string; job: string };
</script>

<script lang="ts">
	import { Button, Field, Hidden, IconButton } from '#lib/components/ui/index.js';
	import { EVENT_JOB_KEYS, JOB_WORDS, MAX_NEEDS, MAX_ROLES } from '#lib/events.js';

	let { lines = $bindable([]) }: { lines: CrewLine[] } = $props();

	const jobOptions = [
		{ value: '', label: 'Anyone on the team' },
		...EVENT_JOB_KEYS.map((k) => ({ value: k, label: `${JOB_WORDS[k]} trained` }))
	];
	const blank = (): CrewLine => ({ id: '', name: '', needs: '1', job: '' });
</script>

<fieldset class="roles stack">
	<legend>The crew it needs</legend>
	<p class="quiet">
		Name each role and how many. Tie it to a job and only people trained in it can take it
		themselves; you can still put a learner in.
	</p>
	{#each lines as line, i (i)}
		<div class="role-line">
			<Hidden fields={{ roleId: line.id }} />
			<div class="role-name">
				<Field label="Role" id="role-name-{i}" name="roleName" bind:value={line.name} />
			</div>
			<Field
				label="How many"
				id="role-needs-{i}"
				name="roleNeeds"
				type="number"
				min="1"
				max={MAX_NEEDS}
				bind:value={line.needs}
			/>
			<Field
				label="Job"
				id="role-job-{i}"
				name="roleJob"
				type="select"
				options={jobOptions}
				bind:value={line.job}
			/>
			<IconButton
				icon="close"
				label="Take off the role {line.name || i + 1}"
				onclick={() => (lines = lines.filter((_, n) => n !== i))}
			/>
		</div>
	{/each}
	{#if lines.length < MAX_ROLES}
		<div>
			<Button
				type="button"
				variant="secondary"
				size="sm"
				icon="plus"
				onclick={() => (lines = [...lines, blank()])}
			>
				Add a role
			</Button>
		</div>
	{/if}
</fieldset>

<style>
	.roles {
		border: 0;
		padding: 0;
		margin: 0;
		min-width: 0;
	}
	.roles legend {
		font-weight: var(--w-semi);
		padding: 0;
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
	}
	.role-line {
		display: grid;
		grid-template-columns: minmax(0, 4fr) minmax(0, 2fr) minmax(0, 5fr) auto;
		gap: var(--s-2);
		align-items: end;
	}
	@media (max-width: 479.98px) {
		.role-line {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
		}
		.role-name {
			grid-column: 1 / -1;
		}
	}
</style>
