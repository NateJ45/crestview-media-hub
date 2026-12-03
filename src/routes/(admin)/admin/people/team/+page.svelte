<script lang="ts">
	// Your team (team leads): who is on the teams you lead, and one form to add a member. You can
	// add and remove members only, never a lead and never another team. First names only. Members
	// who come from the Sheet (the Training tab or the schedule) say so and have no button: they
	// are changed in the Sheet. One lead element: the people on the team; the add form is the
	// one primary action below it.
	import { enhance } from '$app/forms';
	import {
		Button,
		Card,
		EmptyState,
		Field,
		FormLayout,
		SectionHeader,
		Segmented
	} from '#lib/components/ui/index.js';
	import TeamPicker from '#lib/components/admin/TeamPicker.svelte';
	import TeamsMatrix from '#lib/components/admin/TeamsMatrix.svelte';
	import { TEAM_LABELS, type TeamId, type TeamLevel } from '#lib/teams.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// The first team they lead is the starting pick; the picker moves it from there.
	// svelte-ignore state_referenced_locally
	let team = $state<TeamId>(data.teams[0] ?? 'creative');
	let level = $state<TeamLevel>('member');
	let mode = $state('roster');
	let person = $state('');
	let name = $state('');
	let email = $state('');
	// Who can still be added to the chosen team: people already on it are left out.
	const choices = $derived(data.teamPeople.filter((p) => !p.onTeams.includes(team)));
	$effect(() => {
		if (person && !choices.some((p) => p.value === person)) person = '';
	});
	let busy = $state(false);
	const done = () => {
		busy = true;
		return async ({
			update,
			result
		}: {
			update: (o?: { reset?: boolean }) => Promise<void>;
			result: { type: string };
		}) => {
			await update({ reset: false });
			if (result.type === 'success') {
				person = '';
				name = '';
				email = '';
			}
			busy = false;
		};
	};
	const names = $derived(data.teams.map((t) => TEAM_LABELS[t]).join(' and '));
</script>

<AdminHeader
	status={data.teams.length ? `You lead ${names}` : ''}
	lede="You can add a member to the team you lead or take one off. Leads are set by an admin."
/>

<div class="stack">
	{#if data.teams.length === 0}
		<EmptyState title="No team to show" icon="team">
			{data.youthOn
				? 'You are not a lead of a team just now.'
				: 'The youth account is switched off, so its team is hidden for now.'}
		</EmptyState>
	{:else}
		<SectionHeader
			id="lead-team-h"
			fill
			title={names}
			count={data.teamRows.length}
			lede="Members marked Sheet come from the Training tab or the schedule, so they change in the Sheet. Everyone else you can take off."
		/>
		<TeamsMatrix
			rows={data.teamRows}
			teams={data.teams}
			removable={(c) => c.level === 'member'}
			tagOffRoster={false}
			emptyWords="Nobody is on your team yet. Add the first person below."
		/>
		{#if form?.message}
			<p class={form.ok ? 'adm-saved' : 'adm-problem'} role={form.ok ? 'status' : 'alert'}>
				{form.message}
			</p>
		{/if}

		<Card title="Add a member">
			<form method="POST" action="?/teamAdd" use:enhance={done}>
				<FormLayout wide>
					<Segmented
						name="who-kind"
						legend="Who is joining"
						bind:value={mode}
						options={[
							{ value: 'roster', label: 'On the Roster' },
							{ value: 'off', label: 'Not on the rota' }
						]}
					/>
					{#if mode === 'roster'}
						<Field
							type="select"
							id="lead-person"
							label="Who"
							name="personKey"
							bind:value={person}
							required
							options={[{ value: '', label: 'Choose someone on the Roster' }, ...choices]}
						/>
					{:else}
						<div class="form-row">
							<Field
								label="Their name"
								id="lead-name"
								name="name"
								autocomplete="off"
								maxlength={80}
								required
								bind:value={name}
							/>
							<Field
								label="Their email address"
								id="lead-email"
								name="email"
								type="email"
								inputmode="email"
								autocomplete="off"
								required
								bind:value={email}
							/>
						</div>
					{/if}
					<TeamPicker teams={data.teams} levels={['member']} bind:team bind:level />
					{#snippet actions()}
						<Button
							type="submit"
							icon="check"
							disabled={busy || (mode === 'roster' ? !person : !name.trim() || !email.trim())}
						>
							Add to {TEAM_LABELS[team]}
						</Button>
					{/snippet}
				</FormLayout>
			</form>
		</Card>
	{/if}
</div>
