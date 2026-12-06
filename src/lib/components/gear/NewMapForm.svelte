<script lang="ts">
	// "New map": where the new map starts from (docs/BOOTH-MAP-PLAN.md, Phase 4). A plain GET to
	// the editor: nothing is saved until Save is pressed there. One map per room still holds, so a
	// room that has a map says so beside its name.
	import { Button, Card, Field } from '#lib/components/ui/index.js';

	let {
		rooms,
		maps
	}: {
		rooms: string[];
		/** The signal maps that can be copied, and the room each one is in. */
		maps: { id: string; name: string; room: string; kind: string }[];
	} = $props();

	const signal = $derived(maps.filter((m) => m.kind !== 'shots'));
	let start = $state('blank');
	let room = $state('');
	let from = $state('');
	const copying = $derived(start === 'copy');
	const taken = $derived(new Set(maps.map((m) => m.room.toLowerCase())));
	// The first map is the one a select shows before anything is picked.
	$effect(() => {
		if (!from) from = signal[0]?.id ?? '';
	});
	const ready = $derived(!copying || (!!room && !!from));

	const starters = [
		{ value: 'blank', label: 'Blank' },
		{ value: 'copy', label: "Copy another map's layout" },
		{ value: 'small-room', label: 'Small room (desk, stagebox, projector)' },
		{ value: 'stream-rack', label: 'Stream rack (desk, switcher, stream PC)' }
	];
</script>

<Card title="New map">
	<form class="new" method="get" action="/admin/gear/map/new">
		<Field
			label="Start from"
			id="new-start"
			name="start"
			type="select"
			options={starters}
			bind:value={start}
		/>
		<Field
			label="Room"
			id="new-room"
			name="room"
			type="select"
			options={[
				{ value: '', label: copying ? 'Pick the room' : 'Say in the editor' },
				...rooms.map((r) => ({
					value: r,
					label: taken.has(r.toLowerCase()) ? `${r} (already has a map)` : r
				}))
			]}
			bind:value={room}
			hint={copying
				? 'Gear that is not in this room comes across as a label box with the gear name.'
				: undefined}
		/>
		{#if copying}
			<Field
				label="Copy from"
				id="new-from"
				name="from"
				type="select"
				options={signal.map((m) => ({
					value: m.id,
					label: m.name ? `${m.name} (${m.room})` : m.room
				}))}
				bind:value={from}
			/>
		{/if}
		<p class="actions">
			<Button type="submit" icon="plus" disabled={!ready}>Start the map</Button>
		</p>
		<p class="note">Nothing is saved until you press Save in the editor.</p>
	</form>
</Card>

<style>
	.new {
		display: grid;
		gap: var(--s-3);
		max-width: 32rem;
	}
	.actions {
		margin: 0;
	}
	.note {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
