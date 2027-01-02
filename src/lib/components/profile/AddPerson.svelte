<script lang="ts">
	// "Add person" to AV (DESIGN.md "Team directory and profiles"): who they are, what they can do and
	// whether they go on the schedule, in one sheet and one save. The People page holds the one copy:
	// "Add person", the team's card, its schedule view, an old link (?add=1) and a sign-up (?from=)
	// all open it. Only a name and an address are asked for; the rest starts at its likeliest answer,
	// with the same controls and words as the person's own panel (PersonControls).
	// It posts `rosterAdd` (roster.edit), which checks it all again, and nothing is sent to anybody.
	// `onopen` opens a person's own panel: the new one, or whoever is here already.
	import { untrack, type Snippet } from 'svelte';
	import type { ActionResult } from '$app/forms';
	import { catalog } from '#lib/catalog.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		Button,
		Field,
		QuickPick,
		QuickRow,
		QuickRows,
		QuickSelect,
		Sheet
	} from '#lib/components/ui/index.js';
	import { NETWORK_WORDS, busyEnhance, toastFor } from '#lib/forms/enhance.js';
	import { quickSave } from '#lib/forms/quick-save.js';
	import { expand } from '#lib/motion.js';
	import { LEVELS, LEVEL_WORDS, type Level } from '#lib/person-edit.js';
	import { fitsName } from '#lib/people-list.js';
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
		elsewhere,
		onopen
	}: {
		open?: boolean;
		/** Everybody on the list already: for the name the schedule gives them, and "already here". */
		known: readonly Known[];
		/** The service choices Setup holds. */
		services?: readonly string[];
		/** A sign-up's own answers: the form starts filled in. */
		from?: EnquiryPrefill | null;
		/** Who to ask about the other teams, at the foot of the form. */
		elsewhere?: Snippet;
		/** Shut this and open that person's panel. */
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
		!typed.length || twin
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
	// Beside the button: what is still missing, then what the press will do.
	const note = $derived(
		!typed.length
			? 'Start with their name.'
			: twin || !called
				? undefined
				: !email.trim()
					? 'Add their email next.'
					: on
						? 'They go on the schedule.'
						: 'They are only kept on the list.'
	);
	const changed = $derived(
		name.trim() !== (from?.name ?? '') || email.trim() !== (from?.email ?? '')
	);
	const YES_NO = [
		{ value: 'yes', label: 'Yes' },
		{ value: 'no', label: 'No' }
	];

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
			onopen(rota);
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
	title="Add a person to AV"
	subtitle="Nothing is sent to them now."
	dirty={!busy && changed}
	{note}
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
				{[
					`From their sign-up: ${from.jobs}.`,
					...(from.email ? [] : ['They left a phone number, so ask for an email address.'])
				].join(' ')}
			</p>
		{/if}
		<div class="who">
			<Field
				label="Name"
				id="{id}-name"
				name="name"
				autocomplete="off"
				data-autofocus={!from || from.email ? true : undefined}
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
				data-autofocus={from && !from.email ? true : undefined}
				bind:value={email}
				error={mailSlip}
				onblur={() => (left = true)}
				hint="They sign in with it."
			/>
			{#if problem?.field === 'email' && problem.person}{@render here(problem.person)}{/if}
		</div>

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

		<QuickRows title="Schedule">
			<QuickRow label="On the schedule">
				<QuickPick
					options={YES_NO}
					value={on ? 'yes' : 'no'}
					label="On the AV schedule"
					onpick={(v) => (on = v === 'yes')}
				/>
				{#snippet below()}
					<p class="means">
						{on
							? 'They can sign in and be given a Sunday, and they get the weekly email.'
							: 'They are kept on the list, but cannot sign in or be given a Sunday yet.'}
					</p>
				{/snippet}
			</QuickRow>
			<QuickRow label="Services" id="{id}-services">
				<QuickSelect
					id="{id}-services"
					options={servicesInOrder(services).map((v) => ({ value: v, label: servicesLabel(v) }))}
					value={service}
					onpick={(v) => (service = v)}
				/>
			</QuickRow>
			{#if from?.creative}
				<QuickRow label="On the Creative schedule">
					{#snippet sub()}For Photo and Video.{/snippet}
					<QuickPick
						options={YES_NO}
						value={creative ? 'yes' : 'no'}
						label="On the Creative schedule"
						onpick={(v) => (creative = v === 'yes')}
					/>
				</QuickRow>
			{/if}
		</QuickRows>
		<input type="hidden" name="services" value={service} />
		{#if from}<input type="hidden" name="enquiry" value={from.id} />{/if}
		{#if on}<input type="hidden" name="onRota" value="on" />{/if}
		{#if creative}<input type="hidden" name="creativeRota" value="on" />{/if}
		{@render elsewhere?.()}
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
		<Button type="button" variant="secondary" size="sm" onclick={() => onopen(p.rota)}>
			Open {p.name}
		</Button>
	</div>
{/snippet}

<style>
	.add {
		display: grid;
		gap: var(--s-6);
	}
	.who {
		display: grid;
		gap: var(--s-4);
	}
	p {
		margin: 0;
		color: var(--ink2);
	}
	.means {
		flex-basis: 100%;
		font-size: var(--t-sm);
	}
	.here {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2) var(--s-3);
	}
</style>
