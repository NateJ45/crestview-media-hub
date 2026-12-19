<script lang="ts">
	// One person's profile, inside the directory's Sheet (a bottom sheet on phones, a side
	// panel from 1024px). Words are plain text: no markup, and links are never made clickable.
	import { Avatar, Badge, Button } from '#lib/components/ui/index.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { telHref, type DirectoryPerson } from '#lib/profiles.js';
	import { faceFor } from '#lib/components/ui/face-for.js';
	import JobChips from './JobChips.svelte';
	// `peopleLink` (rota.read) adds "For leaders" (LeaderGlance), fetched only for them.
	import LeaderGlance from './LeaderGlance.svelte';
	import { TEAM_LABELS } from '#lib/teams.js';

	let {
		person,
		moderate,
		peopleLink
	}: { person: DirectoryPerson; moderate: boolean; peopleLink: boolean } = $props();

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
	<Avatar name={person.name} face={person.offRoster ? null : faceFor(person.rota)} size={96} />
	<div class="who">
		{#if person.name !== person.rota}<p class="sub">{person.rota} on the rota</p>{/if}
		{#if person.tags.length}
			<p class="tags">
				{#each person.tags as t (t)}<Badge tone="info">{t}</Badge>{/each}
			</p>
		{/if}
	</div>
</div>

<JobChips jobs={person.jobs} />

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

{#if peopleLink && !person.you && !person.offRoster}
	<LeaderGlance rota={person.rota} />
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

{#if moderate && person.has && person.hidden && !person.you}
	<section class="mod">
		<h3>Leaders</h3>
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
			{person.has.picture || person.has.text || person.hidden.picture || person.hidden.text
				? 'Hiding deletes nothing, and who hid it is recorded. They see a note saying so.'
				: 'They have not added a picture or words yet.'}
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
