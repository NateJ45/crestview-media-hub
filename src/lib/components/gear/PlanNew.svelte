<script lang="ts">
	// "New plan" on the plans list: pick the map and name the change. The rest is filled in on the plan.
	import { enhance } from '$app/forms';
	import { Button, Card, Field } from '#lib/components/ui/index.js';
	import type { PlanProblems } from '#lib/gear-plan.js';

	let {
		maps,
		problems = {}
	}: { maps: { id: string; room: string; name: string }[]; problems?: PlanProblems } = $props();

	let mapId = $state('');
	let name = $state('');
	$effect(() => {
		if (!mapId && maps.length === 1) mapId = maps[0].id;
	});
</script>

<Card title="New plan">
	<form method="post" action="?/add" use:enhance class="new">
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
</Card>

<style>
	.new {
		display: grid;
		gap: var(--space-3);
		max-width: 32rem;
	}
</style>
