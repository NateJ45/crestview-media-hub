<script lang="ts">
	// One team on the People page (DESIGN.md "Team directory and profiles"): the same card for AV,
	// Creative, Worship, Youth and any team added in the hub. Who leads it, its jobs, and for whoever
	// may change them: each job opens its own panel (JobPanel), "Add a job" takes a name and opens
	// the new one, and "Different people at each service", "Add someone" and the way to the rest.
	// What a person may not do is not drawn: one line at the foot says who can, with a way to write to
	// them (`WhoCan`). Every press is checked again on the server.
	import { Button, Chip, ChipRow, QuickEdit, Switch, WhoCan } from '#lib/components/ui/index.js';
	import { catalog } from '#lib/catalog.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { quickSave } from '#lib/forms/quick-save.js';
	import type { DirectoryPerson, PeopleTeam } from '#lib/profiles.js';
	import { TEAM_LABELS } from '#lib/teams.js';

	let {
		team,
		people,
		marks = false,
		jobHref,
		onjob,
		onadd
	}: {
		team: PeopleTeam;
		people: DirectoryPerson[];
		/** This viewer may say who can do its jobs (`marksTeams`): each job opens its panel. */
		marks?: boolean;
		jobHref: (key: string) => string;
		onjob: (key: string) => void;
		/** Opens the page's one "Add someone" sheet (`AddToTeam`) for this team. */
		onadd: () => void;
	} = $props();

	const name = $derived(TEAM_LABELS[team.id] ?? team.id);
	// Youth leaders carry no tag anywhere in the directory, so they are not named here either.
	const leaders = $derived(
		team.id === 'youth' ? [] : people.filter((p) => p.leads.includes(team.id)).map((p) => p.name)
	);
	const own = $derived(catalog().jobs.filter((j) => j.team === team.id && !j.retired));
	const words = $derived(
		(team.id === 'worship' ? (catalog().bandJobs ?? []).filter((j) => !j.retired) : own).map(
			(j) => j.name
		)
	);
	const trained = (key: string) =>
		people.filter((p) => p.jobs.some((j) => j.job === key && j.level === 'trained')).length;
	// Only a team with its own job list has `each`, and only for whoever may change it.
	const mayAdd = $derived(marks && team.each !== null);

	// A new job needs only a name; its panel then opens for who can do it, and the rest.
	let fresh = $state('');
	async function addJob(job: string) {
		const ok = await quickSave({
			action: '/admin/setup?/job',
			fields: { team: team.id, op: 'add', name: job },
			said: `${job} is on the list. Say who can do it.`
		});
		if (ok) fresh = job;
		return ok;
	}
	$effect(() => {
		const made = fresh && own.find((j) => j.name === fresh);
		if (!made) return;
		fresh = '';
		onjob(made.key);
	});

	let saving = $state(false);
</script>

<section class="card" aria-labelledby="team-card-h">
	<div class="top">
		<h2 id="team-card-h">{name} team</h2>
		{#if team.add}
			<Button type="button" variant="secondary" size="sm" icon="plus" onclick={onadd}>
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
		{#if words.length || team.jobsHref}
			<div class:wide={marks}>
				<dt>Jobs</dt>
				<dd>
					{#if marks}
						{#if own.length}
							<ChipRow label="{name} jobs" wrap>
								{#each own as j (j.key)}
									<Chip
										label={j.name}
										icon={j.icon}
										tone={j.hue}
										count={trained(j.key)}
										href={jobHref(j.key)}
									/>
								{/each}
							</ChipRow>
							<p class="sub">Press a job to say who can do it. The number is who is trained.</p>
						{:else}<p>None yet</p>{/if}
						<div class="more">
							{#if mayAdd}
								<QuickEdit
									value=""
									empty="Add a job"
									label="the name of the new {name} job"
									maxlength={24}
									onsave={addJob}
								/>
							{/if}
							{#if team.jobsHref}<a href={team.jobsHref}>Order and past jobs</a>{/if}
						</div>
					{:else}
						{words.join(', ') || 'None yet'}
						{#if team.jobsHref}<a href={team.jobsHref}>Change jobs</a>{/if}
					{/if}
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
	<WhoCan can="people" team={team.id} names={!leaders.length} />
</section>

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
	dd > a {
		margin-inline-start: var(--s-2);
	}
	dd .sub {
		margin-top: var(--s-2);
	}
	/* On a phone the jobs take the card's whole width, under their word. */
	@media (max-width: 479.98px) {
		.wide {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	.more {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
		margin-top: var(--s-2);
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
</style>
