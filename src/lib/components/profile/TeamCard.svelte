<script lang="ts">
	// One team on the People page (DESIGN.md "Team directory and profiles"): the same card for AV,
	// Creative, Worship, Youth and any team added in the hub. Who leads it is its heading's second
	// line, each name opening that person's panel; then its jobs, and for whoever may change them:
	// each job opens its own panel (JobPanel), "Add a job" takes a name and opens the new one, and
	// "Different people at each service" and the way to the rest. Adding a person is the page's own
	// button, in the header, on this view as on every other.
	// What a person may not do is not drawn: one line at the foot says who can, with a way to write to
	// them (`WhoCan`). Every press is checked again on the server.
	import { page } from '$app/state';
	import { Chip, ChipRow, QuickEdit, Switch, WhoCan } from '#lib/components/ui/index.js';
	import { catalog } from '#lib/catalog.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { quickSave } from '#lib/forms/quick-save.js';
	import type { DirectoryPerson, PeopleTeam } from '#lib/profiles.js';
	import { TEAM_LABELS } from '#lib/teams.js';
	import { mayDo, teamInWords } from '#lib/who-can.js';

	let {
		team,
		people,
		marks = false,
		jobHref,
		personHref,
		naming = false,
		onnamed,
		onjob
	}: {
		team: PeopleTeam;
		people: DirectoryPerson[];
		/** This viewer may say who can do its jobs (`marksTeams`): each job opens its panel. */
		marks?: boolean;
		jobHref: (key: string) => string;
		/** This page with that person's panel open. */
		personHref: (rota: string) => string;
		/** The header's "Add a job" led here: its box is open. `onnamed`: shut again with nothing added. */
		naming?: boolean;
		onnamed?: () => void;
		onjob: (key: string) => void;
	} = $props();

	const name = $derived(TEAM_LABELS[team.id] ?? team.id);
	// Youth leaders carry no tag anywhere in the directory, so they are not named here either.
	const leaders = $derived(
		team.id === 'youth' ? [] : people.filter((p) => p.leads.includes(team.id))
	);
	const between = (i: number) => (i === 0 ? '' : i === leaders.length - 1 ? ' and ' : ', ');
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

<!-- Youth has no jobs here and its leaders are not named, so for whoever may add people there is nothing to say. -->
{#if team.id !== 'youth' || !mayDo(page.data.myRoles, 'people', team.id)}
	<section class="card" aria-labelledby="team-card-h">
		<div class="who">
			<h2 id="team-card-h">{teamInWords(team.id)}</h2>
			{#if leaders.length}
				<!-- A name opens that person's panel over this page, so it stays where it is. -->
				<p class="sub" data-sveltekit-reset="false">
					Led by {#each leaders as p, i (p.rota)}{between(i)}<a href={personHref(p.rota)}>
							{p.name}
						</a>{/each}
				</p>
			{:else if team.id !== 'youth' && mayDo(page.data.myRoles, 'leads', team.id)}
				<p class="sub">No leader yet. <a href="/admin/people/roles">Choose a leader</a></p>
			{/if}
		</div>
		{#if marks && (own.length || mayAdd)}
			<div class="jobs">
				<h3>Jobs</h3>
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
				{:else}<p class="sub">None yet.</p>{/if}
				<div class="more">
					{#if mayAdd}
						<QuickEdit
							value=""
							empty="Add a job"
							heading="What is the new job called?"
							label="the name of the new {name} job"
							maxlength={24}
							ready={naming}
							oncancel={onnamed}
							onsave={addJob}
						/>
					{/if}
					{#if team.jobsHref}<a href={team.jobsHref}>Order and past jobs</a>{/if}
				</div>
			</div>
		{:else if words.length || team.jobsHref}
			<p>
				<span class="sub">Jobs:</span>
				{words.join(', ') || 'none yet'}
				{#if team.jobsHref}<a href={team.jobsHref}>Change jobs</a>{/if}
			</p>
		{/if}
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
	.who {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	h2,
	h3,
	p {
		margin: 0;
	}
	h2 {
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	h3 {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	p {
		overflow-wrap: anywhere;
	}
	.jobs {
		display: grid;
		gap: var(--s-2);
	}
	.more {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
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
