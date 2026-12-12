<script lang="ts">
	// Report a problem (Form template with an aside): which day, which service, what happened,
	// was the livestream affected. The leaders are emailed. Two groups ("When it was", "What happened"), aligned choice tiles, and beside the
	// form what sending does and the quicker doors (DESIGN.md "Volunteer forms").
	import { page } from '$app/state';
	import { clearDraft, keepDraft } from '#lib/form-draft.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { untrack } from 'svelte';
	import {
		ActionBar,
		Button,
		Card,
		EmptyState,
		Field,
		FieldGroup,
		FormLayout,
		ListRow,
		PageHeader
	} from '#lib/components/ui/index.js';
	import StepRail from '#lib/components/ui/StepRail.svelte';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import ChoiceGroup from '#lib/components/ChoiceGroup.svelte';
	import FormOutcome from '../FormOutcome.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const typed = untrack(() => (form && 'values' in form ? form.values : null));
	let day = $state(untrack(() => typed?.day ?? data.day));
	let service = $state(untrack(() => typed?.service ?? data.service));
	// Today's service was picked for them: it goes if they move to an earlier day.
	let chose = $state(!!typed);
	let what = $state(typed?.what ?? untrack(() => data.prefill));
	let stream = $state(typed?.stream ?? '');
	let anonymous = $state(typed?.anonymous ?? false);
	let busy = $state(false);

	$effect(() => {
		const d = day;
		untrack(() => {
			if (!chose && data.service) service = d === data.day ? data.service : '';
		});
	});

	const failed = $derived(form?.state ? { message: form.message ?? '' } : null);
	const sent = $derived(!!form && 'sent' in form);
	const dayOptions = $derived([
		{ value: '', label: 'Pick a day' },
		...data.days.map((d) => ({ value: d.id, label: d.label })),
		{ value: data.otherDay, label: 'Another day' }
	]);
	const steps = $derived([
		'The leaders get an email with what you wrote.',
		anonymous
			? 'Your name is left off, so nobody will come back to you about it.'
			: 'One of them may ask you a question so they can fix it.',
		'If it was a piece of gear, it goes on the faults list until it is sorted.'
	]);
</script>

<svelte:head><title>Report a problem · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<div class="head-col by-form-aside" style:--head-m="40rem">
		<PageHeader
			title="Report a problem"
			lede="Something went wrong on a Sunday? Tell the leaders. It helps us fix it."
			back={{ href: '/my/help', label: "Something's wrong" }}
		/>
	</div>
	<div class="split-wrap">
		<div class="split form-aside">
			<div>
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
							use:keepDraft={{ name: 'problem', owner: page.data.draftOwner }}
						>
							<FormLayout>
								<FieldGroup label="When it was">
									<Field
										label="Which day?"
										id="pr-day"
										name="day"
										type="select"
										options={dayOptions}
										bind:value={day}
									/>

									<ChoiceGroup legend="Which service?" cols={1}>
										{#each data.services as o (o)}
											<ChoiceChip
												type="radio"
												name="service"
												value={o}
												label={o}
												shape="tile"
												checked={service === o}
												onchange={() => {
													service = o;
													chose = true;
												}}
											/>
										{/each}
									</ChoiceGroup>
								</FieldGroup>

								<FieldGroup label="What happened">
									<Field
										label="In your own words"
										id="pr-what"
										name="what"
										type="textarea"
										rows={5}
										maxlength={2000}
										hint={day === data.otherDay
											? 'Please say which day it was, too.'
											: 'What you saw or heard, and what you tried.'}
										bind:value={what}
									/>

									<ChoiceGroup legend="Did it affect the livestream?" cols={3}>
										{#each data.streamAnswers as o (o)}
											<ChoiceChip
												type="radio"
												name="stream"
												value={o}
												label={o}
												shape="tile"
												checked={stream === o}
												onchange={() => (stream = o)}
											/>
										{/each}
									</ChoiceGroup>

									<ChoiceChip
										type="checkbox"
										name="anonymous"
										value="yes"
										label="Leave my name off"
										hint="The leaders see the report, not who sent it."
										shape="tile"
										checked={anonymous}
										onchange={() => (anonymous = !anonymous)}
									/>
								</FieldGroup>

								{#if failed}
									<FormOutcome message={failed.message} />
								{/if}
								{#snippet actions()}
									<!-- A phone sends from the docked bar; from 1024px the button is here. -->
									<div class="send-inline">
										<Button type="submit" size="lg" {busy}>Send to the leaders</Button>
									</div>
								{/snippet}
							</FormLayout>
						</form>
					{/if}
				</Card>
			</div>
			<aside class="split-sticky split-col" aria-label="What happens next and quicker help">
				<Card pad="lg">
					<StepRail title="What happens next" {steps} />
				</Card>
				<Card title="On right now?" sem="fixes" pad="flush">
					<ul class="ui-list">
						<ListRow
							sem="act-report"
							title="Quick cards"
							meta="What to try first"
							href="/my/help"
						/>
					</ul>
				</Card>
			</aside>
		</div>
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
