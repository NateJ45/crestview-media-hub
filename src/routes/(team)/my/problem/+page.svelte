<script lang="ts">
	// Report a problem (Form template): which day, which service, what happened, was the
	// livestream affected. Replaces the problem Google Form. The coordinators are emailed.
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { Button, Card, EmptyState, Field, PageHeader } from '#lib/components/ui/index.js';
	import { PROBLEM_FORM_URL } from '#lib/team.js';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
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
</script>

<svelte:head><title>Report a problem · Crestview Media Team</title></svelte:head>

<div class="page-wrap">
	<PageHeader
		title="Report a problem"
		lede="Something went wrong on a Sunday? Tell the coordinators. It helps us fix it."
		back={{ href: '/my', label: 'My Sundays' }}
	/>
	<div class="grid-main">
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
					class="form"
					use:enhance={() => {
						busy = true;
						return async ({ update }) => {
							await update({ reset: false });
							busy = false;
						};
					}}
				>
					<Field label="Which day?" id="pr-day">
						{#snippet children(a)}
							<select class="input" name="day" {...a} bind:value={day}>
								<option value="">Pick a day</option>
								{#each data.days as d (d.id)}<option value={d.id}>{d.label}</option>{/each}
								<option value={data.otherDay}>Another day</option>
							</select>
						{/snippet}
					</Field>

					<fieldset class="set">
						<legend class="lab">Which service?</legend>
						<div class="checks">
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
						</div>
					</fieldset>

					<Field
						label="What happened?"
						id="pr-what"
						hint={day === data.otherDay ? 'Please say which day it was, too.' : undefined}
					>
						{#snippet children(a)}
							<textarea class="input" name="what" rows="5" maxlength="2000" bind:value={what} {...a}
							></textarea>
						{/snippet}
					</Field>

					<fieldset class="set">
						<legend class="lab">Did it affect the livestream?</legend>
						<div class="checks">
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
						</div>
					</fieldset>

					<div class="checks">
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
					<Button type="submit" size="lg" full disabled={busy}>
						{busy ? 'Sending...' : 'Send to the coordinators'}
					</Button>
					<Button variant="quiet" href={PROBLEM_FORM_URL} iconEnd="arrow-right">
						Use the Google Form instead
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
</style>
