<script lang="ts">
	// Report a problem (Form template): which day, which service, what happened, was the
	// livestream affected. Replaces the problem Google Form. The coordinators are emailed.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { untrack } from 'svelte';
	import {
		ActionBar,
		Button,
		Card,
		EmptyState,
		Field,
		FormLayout,
		PageHeader
	} from '#lib/components/ui/index.js';
	import { page } from '$app/state';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import ChoiceGroup from '#lib/components/ChoiceGroup.svelte';
	import FormOutcome from '../FormOutcome.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const typed = untrack(() => (form && 'values' in form ? form.values : null));
	let day = $state(untrack(() => typed?.day ?? data.day));
	let service = $state(typed?.service ?? '');
	let what = $state(typed?.what ?? untrack(() => data.prefill));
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
		lede="Something went wrong on a Sunday? Tell the leaders. It helps us fix it."
		back={{ href: '/my/help', label: "Something's wrong" }}
	/>
	<div class="measure">
		<Card pad="lg" label="Report a problem">
			{#if sent}
				<EmptyState title="Thank you, we've got it" icon="check">
					The leaders have been told.
					{#snippet action()}
						<Button variant="secondary" href="/my/help">Back to Something's wrong</Button>
					{/snippet}
				</EmptyState>
			{:else}
				<form
					id="problem-form"
					method="POST"
					use:busyEnhance={{ busy: (b) => (busy = b), reset: false }}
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
								fallbackUrl={page.data.settings.problemFormUrl}
							/>
						{/if}
						{#snippet actions()}
							<!-- A phone sends from the docked bar; from 1024px the button is here. -->
							<div class="send-inline">
								<Button type="submit" size="lg" {busy}>Send to the leaders</Button>
							</div>
							<Button
								variant="quiet"
								href={page.data.settings.problemFormUrl}
								iconEnd="arrow-right"
							>
								Use the Google Form instead
							</Button>
						{/snippet}
					</FormLayout>
				</form>
			{/if}
		</Card>
	</div>
</div>
{#if !sent}
	<ActionBar
		desktop="hide"
		label="Send the report"
		primary={{
			label: 'Send to the leaders',
			type: 'submit',
			form: 'problem-form',
			busy
		}}
	/>
{/if}

<style>
	@media (max-width: 1023.98px) {
		.send-inline {
			display: none;
		}
	}
</style>
