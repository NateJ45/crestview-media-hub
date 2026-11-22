<script lang="ts">
	// Report a problem (Form template): which day, which service, what happened, was the
	// livestream affected. Replaces the problem Google Form. The coordinators are emailed.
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
	import { PROBLEM_FORM_URL } from '#lib/team.js';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import ChoiceGroup from '../ChoiceGroup.svelte';
	import FormOutcome from '../FormOutcome.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const typed = untrack(() => (form && 'values' in form ? form.values : null));
	let day = $state(untrack(() => typed?.day ?? data.day));
	let service = $state(typed?.service ?? '');
	let what = $state(typed?.what ?? '');
	let stream = $state(typed?.stream ?? '');
	let anonymous = $state(typed?.anonymous ?? false);
	let busy = $state(false);

	const failed = $derived(form?.state ? { state: form.state, message: form.message ?? '' } : null);
	const sent = $derived(!!form && 'sent' in form);
	const dayOptions = $derived([
		{ value: '', label: 'Pick a day' },
		...data.days.map((d) => ({ value: d.id, label: d.label })),
		{ value: data.otherDay, label: 'Another day' }
	]);
</script>

<svelte:head><title>Report a problem · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col narrow">
	<PageHeader
		title="Report a problem"
		lede="Something went wrong on a Sunday? Tell the coordinators. It helps us fix it."
		back={{ href: '/my', label: 'My Sundays' }}
	/>
	<div class="measure">
		<Card pad="lg" label="Report a problem">
			{#if sent}
				<EmptyState title="Thank you, we've got it" icon="check">
					The coordinators have been told.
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
						<Field
							label="Which day?"
							id="pr-day"
							name="day"
							type="select"
							options={dayOptions}
							bind:value={day}
						/>

						<ChoiceGroup legend="Which service?">
							{#each data.services as o (o)}
								<ChoiceChip
									type="radio"
									name="service"
									value={o}
									label={o}
									checked={service === o}
									onchange={() => (service = o)}
								/>
							{/each}
						</ChoiceGroup>

						<Field
							label="What happened?"
							id="pr-what"
							name="what"
							type="textarea"
							rows={5}
							maxlength={2000}
							hint={day === data.otherDay ? 'Please say which day it was, too.' : undefined}
							bind:value={what}
						/>

						<ChoiceGroup legend="Did it affect the livestream?">
							{#each data.streamAnswers as o (o)}
								<ChoiceChip
									type="radio"
									name="stream"
									value={o}
									label={o}
									checked={stream === o}
									onchange={() => (stream = o)}
								/>
							{/each}
						</ChoiceGroup>

						<div>
							<ChoiceChip
								type="checkbox"
								name="anonymous"
								value="yes"
								label="Leave my name off"
								checked={anonymous}
								onchange={() => (anonymous = !anonymous)}
							/>
						</div>

						{#if failed}
							<FormOutcome
								state={failed.state}
								message={failed.message}
								fallbackUrl={PROBLEM_FORM_URL}
							/>
						{/if}
						{#snippet actions()}
							<Button type="submit" size="lg" disabled={busy}>
								{busy ? 'Sending...' : 'Send to the coordinators'}
							</Button>
							<Button variant="quiet" href={PROBLEM_FORM_URL} iconEnd="arrow-right">
								Use the Google Form instead
							</Button>
						{/snippet}
					</FormLayout>
				</form>
			{/if}
		</Card>
	</div>
</div>
