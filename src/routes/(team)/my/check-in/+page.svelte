<script lang="ts">
	// Check-in (Form template): which service, how often, how to reach me, days I'm away.
	// Replaces the quarterly Google Form. A refusal keeps what was typed (bind:, not value=).
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { Button, Card, EmptyState, Field, PageHeader } from '#lib/components/ui/index.js';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import FormOutcome from '../FormOutcome.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const typed = untrack(() => (form && 'values' in form ? form.values : null));
	let services = $state(untrack(() => typed?.services ?? data.defaults.services));
	let often = $state(untrack(() => typed?.often ?? data.defaults.often));
	let contact = $state(untrack(() => typed?.contact ?? data.defaults.contact));
	let away = $state<string[]>(untrack(() => typed?.away ?? []));
	let later = $state(typed?.later ?? '');
	let phone = $state(typed?.phone ?? '');
	let note = $state(typed?.note ?? '');
	let busy = $state(false);

	const failed = $derived(form?.state ? { state: form.state, message: form.message ?? '' } : null);
	const sent = $derived(!!form && 'sent' in form);

	const serviceWords = (v: string) =>
		v === 'Both'
			? 'Both services'
			: v.includes('backup')
				? v.replace(/^(\w+), (\w+) backup$/, '$1, with $2 as a backup')
				: `${v} service`;

	function toggleAway(d: string) {
		away = away.includes(d) ? away.filter((x) => x !== d) : [...away, d];
	}
</script>

<svelte:head><title>Check in · Crestview Media Team</title></svelte:head>

<div class="page-wrap">
	<PageHeader
		title="Check in"
		lede="A few quick answers so the coordinators can plan the rota around you."
		back={{ href: '/my', label: 'My Sundays' }}
	/>
	<div class="grid-main">
		<Card pad="lg" label="Check in">
			{#if sent}
				<EmptyState title="Thank you, that's saved" icon="check">
					The coordinators will see your answers on the Roster.
					{#snippet action()}
						<Button variant="secondary" href="/my">Back to My Sundays</Button>
					{/snippet}
				</EmptyState>
			{:else}
				<form
					method="POST"
					class="form"
					use:enhance={() => {
						busy = true;
						return async ({ update }) => {
							await update({ reset: false });
							busy = false;
						};
					}}
				>
					<fieldset class="set">
						<legend class="lab">Which service can you help at?</legend>
						<div class="checks">
							{#each data.servicesChoices as o (o)}
								<ChoiceChip
									type="radio"
									name="services"
									value={o}
									label={serviceWords(o)}
									checked={services === o}
									onchange={() => (services = o)}
								/>
							{/each}
						</div>
					</fieldset>

					<fieldset class="set">
						<legend class="lab">How often can you help?</legend>
						<div class="checks">
							{#each data.often as o (o.value)}
								<ChoiceChip
									type="radio"
									name="often"
									value={String(o.value)}
									label={o.label}
									checked={often === String(o.value)}
									onchange={() => (often = String(o.value))}
								/>
							{/each}
						</div>
					</fieldset>

					<fieldset class="set">
						<legend class="lab">Best way to reach you</legend>
						<div class="checks">
							{#each data.contactChoices as o (o)}
								<ChoiceChip
									type="radio"
									name="contact"
									value={o}
									label={o}
									checked={contact === o}
									onchange={() => (contact = o)}
								/>
							{/each}
						</div>
					</fieldset>

					<fieldset class="set">
						<legend class="lab">Days you'll be away (optional)</legend>
						<p class="quiet">Tick every day you can't serve. Leave blank if there are none.</p>
						<div class="checks">
							{#each data.dates as d (d.date)}
								<ChoiceChip
									type="checkbox"
									name="away"
									value={d.date}
									label={d.label}
									checked={away.includes(d.date)}
									onchange={() => toggleAway(d.date)}
								/>
							{/each}
						</div>
					</fieldset>

					<Field
						label="Any longer time away later on? (optional)"
						id="ci-later"
						name="later"
						maxlength={1000}
						autocomplete="off"
						bind:value={later}
					/>
					<Field
						label="Phone number (optional)"
						id="ci-phone"
						name="phone"
						type="tel"
						maxlength={40}
						autocomplete="tel"
						bind:value={phone}
					/>
					<Field label="Anything else we should know? (optional)" id="ci-note">
						{#snippet children(a)}
							<textarea class="input" name="note" rows="3" maxlength="1000" bind:value={note} {...a}
							></textarea>
						{/snippet}
					</Field>

					{#if failed}
						<FormOutcome state={failed.state} message={failed.message} />
					{/if}
					<Button type="submit" size="lg" full disabled={busy}>
						{busy ? 'Sending...' : 'Save my check-in'}
					</Button>
				</form>
			{/if}
		</Card>
	</div>
</div>

<style>
	.form {
		display: flex;
		flex-direction: column;
		gap: var(--s-6);
	}
	.set {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.lab {
		padding: 0;
		font-weight: 700;
	}
	.checks {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.quiet {
		color: var(--ink2);
	}
</style>
