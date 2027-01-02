<script lang="ts">
	// "Add person" to a team whose people are kept in the hub (docs/REFERENCE.md "Profiles and team
	// directory"); AV's own is `AddPerson`. One name box: whoever is here already shows under it, each
	// with "Add", and somebody new needs an address too. It posts `teamAdd`, the same write as a lead's
	// "Your team" page, which checks the team again. Nobody is emailed. Saved, their panel opens.
	// A sign-up ("Add to the team" there) fills it in, and says Joined once this is saved.
	import type { Snippet } from 'svelte';
	import { Button, Field, Sheet } from '#lib/components/ui/index.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { expand } from '#lib/motion.js';
	import { fitsName } from '#lib/people-list.js';
	import type { DirectoryPerson, PeopleTeam } from '#lib/profiles.js';
	import { emailSlip } from '#lib/roster-edit.js';
	import { TEAM_LABELS } from '#lib/teams.js';
	import type { EnquiryPrefill } from '#lib/server/enquiries.js';

	let {
		team,
		open = $bindable(false),
		people,
		from = null,
		elsewhere,
		onopen
	}: {
		team: PeopleTeam | null;
		open?: boolean;
		/** The page's own people: whoever joins the team shows here after the save. */
		people: readonly DirectoryPerson[];
		/** A sign-up's own answers: the form starts filled in. */
		from?: EnquiryPrefill | null;
		/** Who to ask about the other teams, at the foot of the form. */
		elsewhere?: Snippet;
		onopen: (rota: string) => void;
	} = $props();

	const id = $props.id();
	const name = $derived(team ? (TEAM_LABELS[team.id] ?? team.id) : '');
	let typed = $state('');
	let email = $state('');
	let left = $state(false);
	let busy = $state(false);
	// Which button is on its way: one person's "Add", or the form's own ('').
	let pressed = $state('');
	// Every opening starts empty, or with what the sign-up already says: what was typed for one team
	// never carries to the next.
	$effect.pre(() => {
		if (!open) return;
		typed = from?.name ?? '';
		email = from?.email ?? '';
		left = false;
	});
	const found = $derived((team?.add ?? []).filter((p) => fitsName(p.label, typed)).slice(0, 5));
	const first = $derived(typed.trim().split(/\s+/)[0] ?? '');
	const ready = $derived(!!typed.trim() && !!email.trim() && !emailSlip(email));
	const on = () => people.filter((p) => team && p.teams.includes(team.id)).map((p) => p.rota);
	let had: string[] = [];
	// Enter never picks a person by itself: it adds the new one once the form is ready, else it goes
	// to the first match's "Add".
	function onEnter(e: KeyboardEvent) {
		if (e.key !== 'Enter' || !found.length) return;
		e.preventDefault();
		const form = (e.currentTarget as HTMLInputElement).form;
		if (!ready) form?.querySelector<HTMLButtonElement>('ul button')?.focus();
		else if (!busy) form?.requestSubmit();
	}
</script>

<Sheet
	bind:open
	side="right"
	title="Add a person to {name}"
	subtitle="Nothing is sent to them now."
	dirty={!busy && (typed.trim() !== (from?.name ?? '') || email.trim() !== (from?.email ?? ''))}
>
	<form
		id="{id}-form"
		class="add"
		method="POST"
		action="?/teamAdd"
		use:busyEnhance={{
			busy: (b) => (busy = b),
			toast: true,
			reset: false,
			before: ({ submitter }) => {
				pressed = submitter?.getAttribute('value') ?? '';
				had = on();
			},
			after: (r) => {
				if (r.type !== 'success') return;
				open = false;
				const joined = on().filter((p) => !had.includes(p));
				if (joined.length === 1) onopen(joined[0]);
			}
		}}
	>
		<input type="hidden" name="team" value={team?.id ?? ''} />
		<input type="hidden" name="level" value="member" />
		{#if from}
			<input type="hidden" name="enquiry" value={from.id} />
			<p>
				{[
					`From their sign-up: ${from.jobs}.`,
					...(from.email ? [] : ['They left a phone number, so ask for an email address.'])
				].join(' ')}
			</p>
		{/if}
		<Field
			id="{id}-name"
			label="Name"
			name="name"
			autocomplete="off"
			data-autofocus
			hint="Start typing. Whoever is in the hub already shows here."
			onkeydown={onEnter}
			bind:value={typed}
		/>
		{#if found.length}
			<ul aria-label="In the hub already" transition:expand>
				{#each found as p (p.value)}
					<li>
						<span>{p.label}</span>
						<Button
							type="submit"
							variant="secondary"
							size="sm"
							name="personKey"
							value={p.value}
							aria-label="Add {p.label}"
							busy={busy && pressed === p.value}
						>
							Add
						</Button>
					</li>
				{/each}
			</ul>
		{/if}
		<Field
			id="{id}-email"
			label="Email"
			name="email"
			type="email"
			autocomplete="off"
			hint="Only for somebody new: they sign in with it."
			error={left ? emailSlip(email) : null}
			onblur={() => (left = true)}
			onkeydown={onEnter}
			bind:value={email}
		/>
		{@render elsewhere?.()}
	</form>
	{#snippet footer()}
		<Button type="button" variant="secondary" onclick={() => (open = false)}>Cancel</Button>
		<Button type="submit" form="{id}-form" busy={busy && !pressed} disabled={!ready}>
			{ready ? `Add ${first} to ${name}` : `Add to ${name}`}
		</Button>
	{/snippet}
</Sheet>

<style>
	.add {
		display: grid;
		gap: var(--s-4);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
		border-radius: var(--r-lg);
		box-shadow: var(--ring);
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding-inline: var(--s-4);
	}
	li + li {
		border-top: 1px solid var(--ln);
	}
</style>
