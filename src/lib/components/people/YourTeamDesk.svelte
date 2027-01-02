<script lang="ts">
	// The Your team part of Roles and teams (it was the page /admin/people/team). Props: `desk`, its data
	// (`yourTeamDesk`, teams.lead and not an admin; the page draws this only when it holds it), the form
	// answer and the page's header. Team leads: who is on the teams you lead, and one form to add a member. You can
	// add and remove members only, never a lead and never another team. First names only. Members
	// who come from the Sheet (the Training tab or the schedule) say so and have no button: they
	// are changed in the Sheet. One lead element: the people on the team; the add form is the
	// one primary action below it. Each person's Emails opens a sheet of switches: the lead turns
	// off emails someone on their team should not get (docs/REFERENCE.md "Leader email holds").
	import { deserialize, enhance } from '$app/forms';
	import { reloadPage } from '#lib/reload.js';
	import { toast } from '#lib/toast.svelte.js';
	import EmailHolds from '#lib/components/admin/EmailHolds.svelte';
	import type { HoldKind } from '#lib/email-holds.js';
	import type { TeamPersonRow } from '#lib/server/teams-screen.js';
	import {
		Button,
		Card,
		EmptyState,
		Field,
		FormLayout,
		SectionHeader,
		Segmented,
		Sheet,
		WhoCan
	} from '#lib/components/ui/index.js';
	import TeamPicker from '#lib/components/admin/TeamPicker.svelte';
	import TeamsMatrix from '#lib/components/admin/TeamsMatrix.svelte';
	import { TEAM_LABELS, type TeamId, type TeamLevel } from '#lib/teams.js';
	import type { YourTeamData } from '#lib/server/your-team-route.js';
	import type { DeskHead } from './desk-head.js';

	type Props = {
		desk: YourTeamData;
		form?: { message?: string; ok?: boolean } | null;
		head: DeskHead;
	};
	let { desk: data, form, head }: Props = $props();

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
	// ---- Emails for one person: each switch saves at once, with Undo ----
	let mailOpen = $state(false);
	let mailKey = $state('');
	const mailRow = $derived(data.teamRows.find((r) => r.key === mailKey));
	let mailBusy = $state<string | null>(null);
	const openEmails = (r: TeamPersonRow) => {
		mailKey = r.key;
		mailOpen = true;
	};
	async function holdChange(row: TeamPersonRow, kind: HoldKind, hold: boolean) {
		mailBusy = kind;
		try {
			const body = new FormData();
			body.set('who', row.key);
			body.set('name', row.name);
			body.set('kind', kind);
			body.set('hold', hold ? 'on' : 'off');
			const res = await fetch('?/teamEmailHold', {
				method: 'POST',
				body,
				headers: { 'x-sveltekit-action': 'true' }
			});
			const out = deserialize(await res.text());
			const msg =
				out.type === 'success' || out.type === 'failure'
					? (out.data as { message?: string } | undefined)?.message
					: undefined;
			if (out.type !== 'success') throw new Error(msg ?? 'That did not work. Try again.');
			await reloadPage();
			toast.show({
				message: msg ?? 'Saved.',
				tone: 'ok',
				duration: 10000,
				undo: () => holdChange(row, kind, !hold)
			});
		} catch (e) {
			await reloadPage();
			toast.show({ message: (e as Error).message, tone: 'error' });
		} finally {
			mailBusy = null;
		}
	}
	const names = $derived(data.teams.map((t) => TEAM_LABELS[t]).join(' and '));
</script>

{@render head({ status: data.teams.length ? `You lead ${names}` : '' })}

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
			lede="Members marked Rota come from their training marks or the schedule, so they change there. Everyone else you can take off."
		/>
		<TeamsMatrix
			rows={data.teamRows}
			teams={data.teams}
			removable={(c) => c.level === 'member'}
			tagOffRoster={false}
			onemails={openEmails}
			held={data.holds}
			emptyWords="Nobody is on your team yet. Add the first person below."
		/>
		<WhoCan can="leads" team={data.teams[0]} />
		{#if form?.message}
			<p class={form.ok ? 'adm-saved' : 'adm-problem'} role={form.ok ? 'status' : 'alert'}>
				{form.message}
			</p>
		{/if}

		<Sheet
			bind:open={mailOpen}
			title={mailRow ? `Emails for ${mailRow.name}` : 'Emails'}
			closeLabel="Done"
		>
			{#if mailRow}
				{@const r = mailRow}
				<EmailHolds
					who={r.name}
					held={data.holds[r.key] ?? []}
					kinds={data.holdKinds}
					allowAll={data.allowAll[r.key] ?? false}
					busy={mailBusy}
					onchange={(kind, hold) => holdChange(r, kind, hold)}
				/>
			{:else}
				<p class="adm-muted">They are not on your team any more.</p>
			{/if}
		</Sheet>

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
