<script lang="ts">
	// "Already know this job? Tell us" (ACADEMY-PLAN phase 4): the training form that was
	// /my/training, in a Sheet on the job page. For each job: can do it, learning, or not for me.
	// Starts from what the Training tab says now; sends the Sheet's trainingUpdate action.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { untrack } from 'svelte';
	import { Button, EmptyState, Field, FormLayout, Sheet } from '#lib/components/ui/index.js';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import ChoiceGroup from '#lib/components/ChoiceGroup.svelte';
	import FormOutcome from '../../FormOutcome.svelte';
	import { page } from '$app/state';

	type Level = { value: string; label: string };
	type Values = { jobs: Record<string, string>; note: string };
	let {
		open = $bindable(false),
		tell,
		form
	}: {
		open?: boolean;
		tell: {
			jobs: { key: string; label: string }[];
			levels: Level[];
			defaults: Values;
			/** Kept in the hub for the Creative leaders (creative-forms.ts), not the Sheet. */
			hub?: boolean;
		};
		form: { trainingSent?: true; trainingState?: string; message?: string; values?: Values } | null;
	} = $props();

	const start = untrack(() => form?.values ?? tell.defaults);
	let picks = $state<Record<string, string>>({ ...start.jobs });
	let note = $state(start.note);
	let busy = $state(false);
	const failed = $derived(
		form?.trainingState ? { state: form.trainingState, message: form.message ?? '' } : null
	);
</script>

<Sheet bind:open title="Already know a job? Tell us">
	{#if form?.trainingSent}
		<EmptyState title="Thank you, that's saved" icon="check">
			{tell.hub
				? 'The Creative leaders will see your answers in the hub.'
				: 'The leaders will see your answers on the Training tab.'}
		</EmptyState>
	{:else}
		<p class="hint">Where are you with each job? The leaders use it to plan who shadows whom.</p>
		<form
			method="POST"
			action="?/training"
			use:busyEnhance={{ busy: (b) => (busy = b), reset: false }}
		>
			<FormLayout>
				{#each tell.jobs as j (j.key)}
					<ChoiceGroup legend={j.label}>
						{#each tell.levels as l (l.value)}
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
						state={failed.state as never}
						message={failed.message}
						fallbackUrl={tell.hub ? undefined : page.data.settings.trainingFormUrl}
					/>
				{/if}
				{#snippet actions()}
					<Button type="submit" size="lg" {busy}>Save my training</Button>
				{/snippet}
			</FormLayout>
		</form>
	{/if}
</Sheet>
