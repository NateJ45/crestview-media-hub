<script lang="ts">
	// "New plan" on the plans list, in a side sheet: pick the map and name the change. The rest is
	// filled in on the plan.
	import { enhance } from '$app/forms';
	import { Button, Field, Sheet } from '#lib/components/ui/index.js';
	import type { PlanProblems } from '#lib/gear-plan.js';

	let {
		open = $bindable(false),
		maps,
		problems = {},
		preset = { map: '', name: '' }
	}: {
		open?: boolean;
		maps: { id: string; room: string; name: string }[];
		problems?: PlanProblems;
		/** From "Start a plan" on Worth replacing?: a map and a first name for the change. */
		preset?: { map: string; name: string };
	} = $props();

	let mapId = $state('');
	let name = $state('');
	$effect(() => {
		if (!mapId && maps.length === 1) mapId = maps[0].id;
	});
	$effect(() => {
		if (preset.map && !mapId && maps.some((m) => m.id === preset.map)) mapId = preset.map;
		if (preset.name && !name) name = preset.name;
	});
</script>

<Sheet bind:open title="New plan" side="right">
	<form method="post" action="?view=manage&/addPlan" use:enhance class="new">
		<Field
			label="Which map?"
			id="plan-map"
			type="select"
			options={[
				{ value: '', label: 'Pick a room' },
				...maps.map((m) => ({ value: m.id, label: `${m.room}: ${m.name}` }))
			]}
			bind:value={mapId}
		/>
		<input type="hidden" name="mapId" value={mapId} />
		<Field
			label="What is the change?"
			id="plan-name"
			name="name"
			placeholder="For example: a second stream PC"
			maxlength={80}
			bind:value={name}
			error={problems.name}
		/>
		<Button type="submit" disabled={!mapId || !name.trim()}>Start the plan</Button>
	</form>
</Sheet>

<style>
	.new {
		display: grid;
		gap: var(--s-3);
	}
</style>
