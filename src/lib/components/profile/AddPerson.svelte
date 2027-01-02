<script lang="ts">
	// "Add someone" to AV (DESIGN.md "Team directory and profiles"): who they are, what they can do and
	// whether they go on the schedule, in one sheet and one save. The People page holds the one copy:
	// "Add person", the team's card, its schedule view, an old link (?add=1) and a sign-up (?from=)
	// all open it. Only a name and an address are asked for; the rest starts at its likeliest answer.
	// It posts `rosterAdd` (roster.edit), which checks it all again, and nothing is sent to anybody.
	// `onopen` opens a person's own panel: the new one, or whoever is here already.
	import { untrack } from 'svelte';
	import type { ActionResult } from '@sveltejs/kit';
	import { catalog } from '#lib/catalog.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		Button,
		Field,
		FieldGroup,
		QuickPick,
		QuickRow,
		QuickRows,
		Sheet
	} from '#lib/components/ui/index.js';
	import { NETWORK_WORDS, busyEnhance, toastFor } from '#lib/forms/enhance.js';
	import { quickSave } from '#lib/forms/quick-save.js';
	import { expand } from '#lib/motion.js';
	import { LEVELS, LEVEL_WORDS, type Level } from '#lib/person-edit.js';
	import { fitsName } from '#lib/profiles.js';
	import { emailSlip, scheduleName, servicesInOrder, servicesLabel } from '#lib/roster-edit.js';
	import { toast } from '#lib/toast.svelte.js';
	import type { EnquiryPrefill } from '#lib/server/enquiries.js';

	interface Known {
		rota: string;
		name: string;
	}

	let {
		open = $bindable(false),
		known,
		services = ['Both'],
		from = null,
		onopen
	}: {
		open?: boolean;
		/** Everybody on the list already: for the name the schedule gives them, and "already here". */
		known: readonly Known[];
		/** The service choices Setup holds. */
		services?: readonly string[];
		/** A sign-up's own answers: the form starts filled in. */
		from?: EnquiryPrefill | null;
		onopen: (rota: string) => void;
	} = $props();

	const id = $props.id();
	const jobs = $derived(catalog().jobs.filter((j) => j.team === 'av' && !j.retired));
	let name = $state('');
	let email = $state('');
	let levels = $state<Record<string, Level>>({});
	let on = $state(true);
	let service = $state('Both');
	let creative = $state(false);
	let left = $state(false);
	let busy = $state(false);
	let problem = $state.raw<{ field?: string; message: string; person?: Known } | null>(null);

	// Every opening starts empty, or with what the sign-up already says.
	$effect.pre(() => {
		if (!open) return;
		untrack(() => {
			name = from?.name ?? '';
			email = from?.email ?? '';
			levels = Object.fromEntries((from?.jobKeys ?? []).map((k) => [k, 'Training' as const]));
			on = true;
			service = 'Both';
			creative = !!from?.creative;
			left = false;
			problem = null;
		});
	});

	const low = (s: string) => s.trim().toLowerCase();
	const typed = $derived(name.trim().split(/\s+/).filter(Boolean));
	const called = $derived(
		scheduleName(
			name,
			known.map((k) => k.rota)
		)
	);
	// The same whole name: the same person, so they are opened, not added twice.
	const twin = $derived(known.find((k) => low(k.name) === low(typed.join(' '))) ?? null);
	// Somebody whose name starts the way this one does, in case it is them.
	const alike = $derived(
		(typed[0] ?? '').length < 3 ? [] : known.filter((k) => fitsName(k.name, name)).slice(0, 2)
	);
	const nameHint = $derived(
		!typed.length
			? 'First and last name.'
			: !called
				? typed.length > 1
					? `There is a ${typed.join(' ')} already, so write the last name in full.`
					: `There is a ${typed[0]} already, so add a last name.`
				: low(called) === low(typed[0])
					? `The schedule will call them ${called}.`
					: `The schedule will call them ${called}, because there is a ${typed[0]} already.`
	);
	const nameSlip = $derived(
		problem?.field === 'name' ? problem.message : twin ? `${twin.name} is already here.` : null
	);
	const mailSlip = $derived(
		problem?.field === 'email' ? problem.message : left ? emailSlip(email) : null
	);
	const ready = $derived(!twin && !!called && !!email.trim() && !emailSlip(email));
	const missing = $derived(
		!typed.length
			? 'Start with their name.'
			: !twin && called && !email.trim()
				? 'Add their email: they sign in with it.'
				: undefined
	);

	function go(rota: string) {
		open = false;
		onopen(rota);
	}
	const putOn = (rota: string) =>
		void quickSave({
			action: '/my/team/people?/rosterPerson',
			fields: { name: rota, status: 'On rota', expected_status: 'Not on rota' },
			said: `${rota} is on the schedule.`
		});
	function answered(r: ActionResult) {
		if (r.type === 'success') {
			const rota = String(r.data?.rota ?? '');
			toast.show({
				message: String(r.data?.message ?? 'They are added.'),
				tone: 'ok',
				link: on ? undefined : { label: `Put ${rota} on the schedule`, onclick: () => putOn(rota) }
			});
			go(rota);
		} else
			problem = {
				message: toastFor(r)?.message ?? NETWORK_WORDS,
				...(r.type === 'failure'
					? { field: r.data?.field as string, person: r.data?.person as Known | undefined }
					: {})
			};
	}
</script>

<Sheet
	bind:open
	side="right"
	size="tall"
	title="Add someone to AV"
	subtitle="Nothing is sent to them now."
	dirty={!busy && !!(name.trim() || email.trim())}
	note={missing}
>
	<form
		id="{id}-form"
		class="add"
		method="POST"
		action="/my/team/people?/rosterAdd"
		use:busyEnhance={{
			busy: (b) => (busy = b),
			update: false,
			before: () => (problem = null),
			after: answered
		}}
	>
		{#if problem && problem.field !== 'name' && problem.field !== 'email'}
			<Notice bad>{problem.message}</Notice>
		{/if}
		{#if from}
			<p>
				From their sign-up: {from.jobs}.{#if !from.email}
					They gave a phone number, so ask them for an email address: they sign in with it.{/if}
			</p>
		{/if}
		<FieldGroup label="Who they are">
			<Field
				label="Name"
				id="{id}-name"
				name="name"
				autocomplete="off"
				maxlength={80}
				bind:value={name}
				error={nameSlip}
				hint={nameHint}
			/>
			{#each twin ? [twin] : alike as p (p.rota)}{@render here(p)}{/each}
			<Field
				label="Email"
				id="{id}-email"
				name="email"
				type="email"
				autocomplete="off"
				bind:value={email}
				error={mailSlip}
				onblur={() => (left = true)}
				hint="They sign in with it."
			/>
			{#if problem?.field === 'email' && problem.person}{@render here(problem.person)}{/if}
		</FieldGroup>

		<QuickRows title="What can they do?">
			{#each jobs as j (j.key)}
				<QuickRow label={j.name} tile={{ icon: j.icon, hue: j.hue }} pick>
					<QuickPick
						options={LEVELS.map((l) => ({ value: l, label: LEVEL_WORDS[l] }))}
						value={levels[j.key] ?? 'Not trained'}
						label={j.name}
						onpick={(v) => (levels[j.key] = v as Level)}
					/>
					<input type="hidden" name="level_{j.key}" value={levels[j.key] ?? 'Not trained'} />
				</QuickRow>
			{/each}
		</QuickRows>

		<FieldGroup label="The schedule">
			<Field
				label="Put them on the schedule"
				id="{id}-on"
				name="onRota"
				type="checkbox"
				bind:checked={on}
				hint={on
					? 'They can sign in and be given a Sunday, and they get the weekly email.'
					: 'They are only kept on the list. They cannot sign in or be given a Sunday yet.'}
			/>
			{#if on}
				<div transition:expand>
					<Field
						label="Which services"
						id="{id}-services"
						name="services"
						type="select"
						options={servicesInOrder(services).map((v) => ({ value: v, label: servicesLabel(v) }))}
						bind:value={service}
					/>
				</div>
			{/if}
			{#if from?.creative}
				<Field
					label="Put them on the Creative schedule too"
					id="{id}-creative"
					name="creativeRota"
					type="checkbox"
					bind:checked={creative}
					hint="For Photo and Video."
				/>
			{/if}
		</FieldGroup>
	</form>
	{#snippet footer()}
		<Button type="button" variant="secondary" onclick={() => (open = false)}>Cancel</Button>
		<Button type="submit" form="{id}-form" {busy} busyLabel="Adding" disabled={!ready}>
			{called && !twin ? `Add ${called}` : 'Add them'}
		</Button>
	{/snippet}
</Sheet>

{#snippet here(p: Known)}
	<div class="here" transition:expand>
		<p>
			{twin || problem?.person
				? 'Is this who you mean?'
				: `Is it ${p.name}? They are already here.`}
		</p>
		<Button type="button" variant="secondary" size="sm" onclick={() => go(p.rota)}>
			Open {p.name}
		</Button>
	</div>
{/snippet}

<style>
	.add {
		display: grid;
		gap: var(--s-6);
	}
	p {
		margin: 0;
		color: var(--ink2);
	}
	.here {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-3);
	}
</style>
