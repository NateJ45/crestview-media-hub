<script lang="ts">
	// One person's profile, inside the directory's Sheet (a bottom sheet on phones, a side
	// panel from 1024px). Words are plain text: no markup, and links are never made clickable.
	import { Avatar, Badge, Button, WhoCan } from '#lib/components/ui/index.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { needsJobs } from '#lib/people-list.js';
	import { telHref, type DirectoryPerson } from '#lib/profiles.js';
	import { faceFor } from '#lib/components/ui/face-for.js';
	import JobChips from './JobChips.svelte';
	// `peopleLink` (rota.read) and `manages` (the teams whose jobs this viewer keeps) add the
	// leaders' part (LeaderGlance), fetched only for them: what they may change comes first.
	import LeaderGlance from './LeaderGlance.svelte';
	import { page } from '$app/state';
	import { jobTeam } from '#lib/rota-teams.js';
	import { TEAM_LABELS } from '#lib/teams.js';
	import { mayDo } from '#lib/who-can.js';

	let {
		person,
		moderate,
		peopleLink,
		manages = []
	}: {
		person: DirectoryPerson;
		moderate: boolean;
		peopleLink: boolean;
		manages?: readonly string[];
	} = $props();

	const leads = $derived((peopleLink || manages.length > 0) && !person.you && !person.offRoster);
	// A job this leader can change is drawn once, with its level to press, not as a chip as well.
	const chips = $derived(
		leads ? person.jobs.filter((j) => !manages.includes(jobTeam(j.job))) : person.jobs
	);
	// Nothing of theirs to hide or show again: no heading for it either.
	const hideable = $derived(
		!!person.has &&
			!!person.hidden &&
			(person.has.picture || person.has.text || person.hidden.picture || person.hidden.text)
	);

	// "Take off" asks once more in place: putting an off-Roster person back means typing them again.
	let leaving = $state('');
	let taking = $state(false);
	let busy = $state<'picture' | 'text' | null>(null);
	const rows = $derived([
		{ what: 'picture' as const, noun: 'picture' },
		{ what: 'text' as const, noun: 'words' }
	]);
</script>

<div class="head">
	<Avatar
		name={person.name}
		face={person.offRoster ? null : faceFor(person.rota)}
		size={leads ? 56 : 96}
	/>
	<div class="who">
		{#if person.off}
			<p class="sub">Not on the schedule</p>
		{:else if person.rota !== person.name && person.rota !== person.name.split(' ')[0]}
			<p class="sub">{person.rota} on the schedule</p>
		{/if}
		{#if person.tags.length}
			<p class="tags">
				{#each person.tags as t (t)}<Badge tone="info">{t}</Badge>{/each}
			</p>
		{/if}
	</div>
	{#if leads && peopleLink}
		<Button href="/admin/people/{encodeURIComponent(person.rota)}" variant="secondary" size="sm">
			Full profile
		</Button>
	{/if}
</div>

{#if chips.length || (!leads && needsJobs(person))}<JobChips jobs={chips} />{/if}
{#if person.you && !person.offRoster}<WhoCan can="myJobs" team={person.teams[0]} />{/if}

{#if leads}
	<LeaderGlance rota={person.rota} name={person.name} fullProfile={peopleLink} />
	<!-- A leader looking at somebody on none of their own teams: whose job it is to change this. -->
	{#if person.teams.length && !person.teams.some((t) => mayDo(page.data.myRoles, 'people', t))}
		<WhoCan can="people" team={person.teams[0]} about={person.name} />
	{/if}
{/if}

{#if person.does}
	<section>
		<h3>What I do</h3>
		<p>{person.does}</p>
	</section>
{/if}
{#if person.bio}
	<section>
		<h3>About</h3>
		<p class="bio">{person.bio}</p>
	</section>
{/if}
{#if person.fact}
	<section>
		<h3>Fun fact or favourite gear</h3>
		<p>{person.fact}</p>
	</section>
{/if}

<!-- A leader has the Roster email above, so "has not shared" would only send them to themselves. -->
{#if person.email || person.phone || !leads}
	<section>
		<h3>Get in touch</h3>
		{#if person.email || person.phone}
			<div class="contact">
				{#if person.email}
					<a class="reach" href="mailto:{person.email}"><span>Email</span>{person.email}</a>
				{/if}
				{#if person.phone}
					<a class="reach" href={telHref(person.phone)}><span>Call</span>{person.phone}</a>
				{/if}
			</div>
		{:else}
			<p class="sub">
				{person.you
					? 'You are not sharing your email or phone with teammates.'
					: `${person.name} has not shared contact details. Ask a leader to pass a message on.`}
			</p>
		{/if}
	</section>
{/if}

{#each Object.entries(person.rows ?? {}) as [team, id] (team)}
	<section class="mod">
		{#if leaving === team}
			<p>Take {person.name} off {TEAM_LABELS[team]}? Dates they are already on stay as they are.</p>
			<form
				class="tags"
				method="POST"
				action="?/teamRemove"
				use:busyEnhance={{ busy: (b) => (taking = b), toast: true }}
			>
				<input type="hidden" name="id" value={id} />
				<Button type="submit" variant="danger" busy={taking}>Take off</Button>
				<Button type="button" variant="quiet" onclick={() => (leaving = '')}>Keep</Button>
			</form>
		{:else}
			<Button type="button" variant="quiet" onclick={() => (leaving = team)}>
				Take off the {TEAM_LABELS[team]} team
			</Button>
		{/if}
	</section>
{/each}

{#if moderate && hideable && person.has && person.hidden && !person.you}
	<section class="mod">
		<h3>Their picture and words</h3>
		{#each rows as r (r.what)}
			{#if person.has[r.what] || person.hidden[r.what]}
				{@const hidden = person.hidden[r.what]}
				<form
					method="POST"
					action="?/hide&who={encodeURIComponent(person.rota)}"
					use:busyEnhance={{ busy: (b) => (busy = b ? r.what : null), toast: true }}
				>
					<input type="hidden" name="person" value={person.rota} />
					<input type="hidden" name="what" value={r.what} />
					<input type="hidden" name="hidden" value={hidden ? 'no' : 'yes'} />
					<Button
						type="submit"
						variant={hidden ? 'secondary' : 'quiet'}
						icon={hidden ? 'check' : 'close'}
						busy={busy === r.what}
					>
						{hidden ? `Show their ${r.noun} again` : `Hide their ${r.noun}`}
					</Button>
				</form>
			{/if}
		{/each}
		<p class="sub">
			Hiding deletes nothing, and who hid it is recorded. They see a note saying so.
		</p>
	</section>
{/if}

<style>
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-4);
	}
	.who {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: var(--s-1);
	}
	p {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.sub {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1h);
	}
	section {
		display: grid;
		gap: var(--s-2);
	}
	h3 {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.bio {
		white-space: pre-line;
	}
	.contact {
		display: grid;
		gap: var(--s-2);
	}
	.reach {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		padding: var(--s-2) var(--s-4);
		border: 1.5px solid var(--ln2);
		border-radius: var(--r-sm);
		overflow-wrap: anywhere;
		transition: background-color var(--dur-1) var(--ease-out);
	}
	.reach:hover {
		background: var(--sf2);
	}
	.reach span {
		flex-shrink: 0;
		font-weight: var(--w-bold);
	}
	.mod {
		border-top: 1px solid var(--ln);
		padding-top: var(--s-4);
		justify-items: start;
	}
</style>
