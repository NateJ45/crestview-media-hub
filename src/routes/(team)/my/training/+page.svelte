<script lang="ts">
	// Training update (Form template): for each job, can I do it, am I learning, or not for me.
	// Replaces the training Google Form. Starts from what the Training tab says now.
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { Button, Card, EmptyState, Field, PageHeader } from '#lib/components/ui/index.js';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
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

<div class="page-wrap">
	<PageHeader
		title="My training"
		lede="Tell the coordinators where you are with each job, so they can plan who shadows whom."
		back={{ href: '/my', label: 'My Sundays' }}
	/>
	<div class="grid-main">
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
					class="form"
					use:enhance={() => {
						busy = true;
						return async ({ update }) => {
							await update({ reset: false });
							busy = false;
						};
					}}
				>
					{#each data.jobs as j (j.key)}
						<fieldset class="set">
							<legend class="lab">{j.label}</legend>
							<div class="checks">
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
							</div>
						</fieldset>
					{/each}

					<Field label="Anything else we should know? (optional)" id="tr-note">
						{#snippet children(a)}
							<textarea class="input" name="note" rows="3" maxlength="1000" bind:value={note} {...a}
							></textarea>
						{/snippet}
					</Field>

					{#if failed}
						<FormOutcome
							state={failed.state}
							message={failed.message}
							fallbackUrl={TRAINING_FORM_URL}
						/>
					{/if}
					<Button type="submit" size="lg" full disabled={busy}>
						{busy ? 'Sending...' : 'Save my training'}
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
