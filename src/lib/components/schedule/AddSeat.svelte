<script lang="ts">
	// One more seat on one date (docs/DESIGN.md "Add a job to a date"): a second camera, or a job
	// the service type does not usually have. Pick the job and service, press Add. To take an extra
	// seat away again, choose "Not needed" on it and save.
	import { enhance } from '$app/forms';
	import { catalog, serviceKeyOf, serviceName } from '#lib/catalog.js';
	import { Button, Field } from '#lib/components/ui/index.js';
	import { rise } from '#lib/motion.js';
	import { orderedServiceIds } from '#lib/service-sort.js';
	import { wholeDayJob } from '#lib/teams.js';

	let { date, day, desk }: { date: string; day: string; desk: 'av' | 'creative' } = $props();

	const options = $derived([
		{ value: '', label: 'Choose a job' },
		...catalog()
			.jobs.filter((j) => j.team === desk && !j.retired)
			.flatMap((j) =>
				wholeDayJob(j)
					? [{ value: `day ${j.key}`, label: `${j.name}, whole day` }]
					: orderedServiceIds(false, date).map((s) => ({
							value: `${serviceKeyOf(s)} ${j.key}`,
							label: `${j.name}, ${serviceName(s)}`
						}))
			)
	]);

	let pick = $state('');
	let busy = $state(false);
	let said = $state<{ ok: boolean; words: string } | null>(null);
	$effect(() => {
		void date;
		said = null;
		pick = '';
	});
</script>

<form
	method="POST"
	action="?/seat"
	class="add"
	use:enhance={() => {
		busy = true;
		said = null;
		return async ({ result, update }) => {
			busy = false;
			const ok = result.type === 'success';
			const words = 'data' in result ? String(result.data?.message ?? '') : '';
			said = { ok, words: ok ? 'Added. It shows here in a few seconds.' : words };
			if (ok) pick = '';
			await update({ reset: false, refreshAll: true });
		};
	}}
>
	<input type="hidden" name="id" value={date} />
	<Field
		type="select"
		id="add-seat"
		label="Add a job on {day}"
		name="seat"
		bind:value={pick}
		{options}
	/>
	<Button type="submit" variant="secondary" disabled={!pick || busy}>
		{busy ? 'Adding' : 'Add'}
	</Button>
	{#if said}
		<p class={said.ok ? 'adm-saved' : 'adm-problem'} role={said.ok ? 'status' : 'alert'} in:rise>
			{said.words || 'That did not save.'}
		</p>
	{/if}
</form>

<style>
	.add {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--s-3);
	}
	.add > :global(:first-child) {
		flex: 1 1 var(--s-10);
		min-width: 0;
	}
	.add p {
		flex-basis: 100%;
	}
</style>
