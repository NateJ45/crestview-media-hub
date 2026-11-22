<script lang="ts">
	// Training update (Form template): for each job, can I do it, am I learning, or not for me.
	// Replaces the training Google Form. Starts from what the Training tab says now.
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
	import { TRAINING_FORM_URL } from '#lib/team.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const typed = untrack(() => (form && 'values' in form ? form.values : null));
	const start = untrack(() => typed ?? data.defaults);
	let picks = $state<Record<string, string>>({ ...start.jobs });
	let note = $state(start.note);
	let busy = $state(false);

	const failed = $derived(form?.state ? { state: form.state, message: form.message ?? '' } : null);
	const sent = $derived(!!form && 'sent' in form);
</script>

<svelte:head><title>Training · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col narrow">
	<PageHeader
		title="My training"
		lede="Tell the coordinators where you are with each job, so they can plan who shadows whom."
		back={{ href: '/my', label: 'My Sundays' }}
	/>
	<div class="measure">
		<Card pad="lg" label="My training">
			{#if sent}
				<EmptyState title="Thank you, that's saved" icon="check">
					The coordinators will see your answers on the Training tab.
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
						{#each data.jobs as j (j.key)}
							<ChoiceGroup legend={j.label}>
								{#each data.levels as l (l.value)}
									<ChoiceChip
										type="radio"
										name={j.key}
										value={l.value}
										label={l.label}
										checked={picks[j.key] === l.value}
										onchange={() => (picks[j.key] = l.value)}
									/>
								{/each}
							</ChoiceGroup>
						{/each}

						<Field
							label="Anything else we should know? (optional)"
							id="tr-note"
							name="note"
							type="textarea"
							rows={3}
							maxlength={1000}
							bind:value={note}
						/>

						{#if failed}
							<FormOutcome
								state={failed.state}
								message={failed.message}
								fallbackUrl={TRAINING_FORM_URL}
							/>
						{/if}
						{#snippet actions()}
							<Button type="submit" size="lg" disabled={busy}>
								{busy ? 'Sending...' : 'Save my training'}
							</Button>
						{/snippet}
					</FormLayout>
				</form>
			{/if}
		</Card>
	</div>
</div>
