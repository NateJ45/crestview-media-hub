<script lang="ts">
	// One team on the People page (DESIGN.md "Team directory and profiles"): the same card for AV,
	// Creative, Worship, Youth and any team added in the hub. Who leads it, its jobs, and for whoever
	// may change them: "Different people at each service", "Add someone" and the way to its jobs.
	// What a person may not do is not drawn, and every press is checked again on the server.
	import { Button, Field, Segmented, Sheet, Switch } from '#lib/components/ui/index.js';
	import { catalog } from '#lib/catalog.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import type { DirectoryPerson, PeopleTeam } from '#lib/profiles.js';
	import { TEAM_LABELS } from '#lib/teams.js';

	let { team, people }: { team: PeopleTeam; people: DirectoryPerson[] } = $props();

	const name = $derived(TEAM_LABELS[team.id] ?? team.id);
	// Youth leaders carry no tag anywhere in the directory, so they are not named here either.
	const leaders = $derived(
		team.id === 'youth' ? [] : people.filter((p) => p.leads.includes(team.id)).map((p) => p.name)
	);
	const jobs = $derived(
		(team.id === 'worship'
			? (catalog().bandJobs ?? [])
			: catalog().jobs.filter((j) => j.team === team.id)
		)
			.filter((j) => !j.retired)
			.map((j) => j.name)
	);

	let saving = $state(false);
	let adding = $state(false);
	let addBusy = $state(false);
	let from = $state('roster');
	let person = $state('');
	let typed = $state('');
	let email = $state('');
	function openAdd() {
		from = 'roster';
		person = typed = email = '';
		adding = true;
	}
	const ready = $derived(from === 'roster' ? !!person : !!typed.trim() && !!email.trim());
</script>

<section class="card" aria-labelledby="team-card-h">
	<div class="top">
		<h2 id="team-card-h">{name} team</h2>
		{#if team.add}
			<Button type="button" variant="secondary" size="sm" icon="plus" onclick={openAdd}>
				Add someone
			</Button>
		{:else if team.addHref}
			<Button href={team.addHref} variant="secondary" size="sm" icon="plus">Add someone</Button>
		{/if}
	</div>
	<dl>
		{#if leaders.length}
			<div>
				<dt>{leaders.length === 1 ? 'Leader' : 'Leaders'}</dt>
				<dd>{leaders.join(', ')}</dd>
			</div>
		{/if}
		{#if jobs.length || team.jobsHref}
			<div>
				<dt>Jobs</dt>
				<dd>
					{jobs.join(', ') || 'None yet'}
					{#if team.jobsHref}<a href={team.jobsHref}>Change jobs</a>{/if}
				</dd>
			</div>
		{/if}
	</dl>
	{#if team.each !== null}
		<form
			class="each"
			method="POST"
			action="?/eachService"
			use:busyEnhance={{ busy: (b) => (saving = b), toast: true }}
		>
			<input type="hidden" name="team" value={team.id} />
			<div>
				<p class="q">Different people at each service</p>
				<p class="sub">
					{team.each
						? 'Each service is filled by itself.'
						: "Putting someone on offers them the day's other services too."}
				</p>
			</div>
			<Switch label="Different people at each service" checked={team.each} disabled={saving} />
		</form>
	{/if}
</section>

{#if team.add}
	<Sheet bind:open={adding} title="Add someone to {name}" width="narrow">
		<form
			class="add"
			method="POST"
			action="?/teamAdd"
			use:busyEnhance={{
				busy: (b) => (addBusy = b),
				toast: true,
				reset: false,
				after: (r) => {
					if (r.type === 'success') adding = false;
				}
			}}
		>
			<input type="hidden" name="team" value={team.id} />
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
					options={[{ value: '', label: 'Choose someone' }, ...team.add]}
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
{/if}

<style>
	.card {
		display: grid;
		gap: var(--s-3);
		padding: var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring);
	}
	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	h2 {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	dl,
	dd,
	p {
		margin: 0;
	}
	/* The label column is as wide as the longest label, in every text size. */
	dl {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: var(--s-2) var(--s-4);
	}
	dl:empty {
		display: none;
	}
	dl div {
		display: grid;
		grid-column: 1 / -1;
		grid-template-columns: subgrid;
	}
	dt {
		color: var(--ink2);
	}
	dd {
		overflow-wrap: anywhere;
	}
	dd a {
		margin-inline-start: var(--s-2);
	}
	/* The switch keeps its full width: only the words wrap. */
	.each {
		display: grid;
		grid-template-columns: minmax(0, 1fr) max-content;
		align-items: center;
		gap: var(--s-3);
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
	}
	.sub {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.add {
		display: grid;
		gap: var(--s-4);
	}
</style>
