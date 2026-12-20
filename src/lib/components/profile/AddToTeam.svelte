<script lang="ts">
	// "Add someone" to one team (docs/REFERENCE.md "Profiles and team directory"): one sheet for the
	// People page, opened from a team's card and from "Add person". It posts `teamAdd`, the same write
	// as a lead's "Your team" page, which checks the team again. Nobody is emailed.
	import { Button, Field, Segmented, Sheet } from '#lib/components/ui/index.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import type { PeopleTeam } from '#lib/profiles.js';
	import { TEAM_LABELS } from '#lib/teams.js';

	let { team, open = $bindable(false) }: { team: PeopleTeam | null; open?: boolean } = $props();

	const name = $derived(team ? (TEAM_LABELS[team.id] ?? team.id) : '');
	let addBusy = $state(false);
	let from = $state('roster');
	let person = $state('');
	let typed = $state('');
	let email = $state('');
	// Every opening starts empty: what was typed for one team never carries to the next.
	$effect(() => {
		if (!open) return;
		from = 'roster';
		person = typed = email = '';
	});
	const ready = $derived(from === 'roster' ? !!person : !!typed.trim() && !!email.trim());
</script>

<Sheet bind:open title="Add someone to {name}" width="narrow">
	<form
		class="add"
		method="POST"
		action="?/teamAdd"
		use:busyEnhance={{
			busy: (b) => (addBusy = b),
			toast: true,
			reset: false,
			after: (r) => {
				if (r.type === 'success') open = false;
			}
		}}
	>
		<input type="hidden" name="team" value={team?.id ?? ''} />
		<input type="hidden" name="level" value="member" />
		<Segmented
			name="add-from"
			legend="Who is joining"
			bind:value={from}
			options={[
				{ value: 'roster', label: 'On the Roster' },
				{ value: 'new', label: 'Someone else' }
			]}
		/>
		{#if from === 'roster'}
			<Field
				type="select"
				id="team-add-person"
				label="Who"
				name="personKey"
				bind:value={person}
				options={[{ value: '', label: 'Choose someone' }, ...(team?.add ?? [])]}
			/>
		{:else}
			<Field
				id="team-add-name"
				label="Their name"
				name="name"
				autocomplete="off"
				maxlength={80}
				bind:value={typed}
			/>
			<Field
				id="team-add-email"
				label="Their email address"
				name="email"
				type="email"
				autocomplete="off"
				hint="They sign in with it. Nothing is sent to them now."
				bind:value={email}
			/>
		{/if}
		<Button type="submit" busy={addBusy} disabled={!ready}>Add to {name}</Button>
	</form>
</Sheet>

<style>
	.add {
		display: grid;
		gap: var(--s-4);
	}
</style>
