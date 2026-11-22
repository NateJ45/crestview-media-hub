<script lang="ts">
	// Check-in (Form template): which service, how often, how to reach me, days I'm away.
	// Replaces the quarterly Google Form. A refusal keeps what was typed (bind:, not value=).
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import {
		Button,
		Card,
		EmptyState,
		Field,
		FormLayout,
		PageHeader
	} from '#lib/components/ui/index.js';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import ChoiceGroup from '../ChoiceGroup.svelte';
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

<div class="page-wrap page-col narrow">
	<PageHeader
		title="Check in"
		lede="A few quick answers so the coordinators can plan the rota around you."
		back={{ href: '/my', label: 'My Sundays' }}
	/>
	<div class="measure">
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
					use:enhance={() => {
						busy = true;
						return async ({ update }) => {
							await update({ reset: false });
							busy = false;
						};
					}}
				>
					<FormLayout>
						<ChoiceGroup legend="Which service can you help at?">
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
						</ChoiceGroup>

						<ChoiceGroup legend="How often can you help?">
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
						</ChoiceGroup>

						<ChoiceGroup legend="Best way to reach you">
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
						</ChoiceGroup>

						<ChoiceGroup
							legend="Days you'll be away (optional)"
							hint="Tick every day you can't serve. Leave blank if there are none."
						>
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
						</ChoiceGroup>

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
						<Field
							label="Anything else we should know? (optional)"
							id="ci-note"
							name="note"
							type="textarea"
							rows={3}
							maxlength={1000}
							bind:value={note}
						/>

						{#if failed}
							<FormOutcome state={failed.state} message={failed.message} />
						{/if}
						{#snippet actions()}
							<Button type="submit" size="lg" disabled={busy}>
								{busy ? 'Sending...' : 'Save my check-in'}
							</Button>
						{/snippet}
					</FormLayout>
				</form>
			{/if}
		</Card>
	</div>
</div>
