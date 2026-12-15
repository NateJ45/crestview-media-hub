<script lang="ts">
	// The usual band for special services (Rota setup, "Special services"): they are not a service
	// type, so they have this sheet of their own. A change reaches the specials still to come; a
	// seat somebody holds stays.
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { Button, FieldGroup, Sheet } from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import BandCounts from './BandCounts.svelte';
	import type { Catalog } from '#lib/catalog.js';

	let {
		open = $bindable(false),
		catalog,
		words: saved
	}: {
		open?: boolean;
		catalog: Catalog;
		words?: { callTime: string; rehearsal: string };
	} = $props();

	const jobs = $derived((catalog.bandJobs ?? []).filter((j) => !j.retired));
	const now = () => {
		const rows = (catalog.bandTypeJobs ?? []).filter((x) => x.type === 'special');
		const row = (key: string) => rows.find((x) => x.job === key);
		return {
			counts: Object.fromEntries(jobs.map((j) => [j.key, row(j.key)?.need ?? 0])),
			optional: Object.fromEntries(jobs.map((j) => [j.key, row(j.key)?.optional ?? false])),
			words: { callTime: saved?.callTime ?? '', rehearsal: saved?.rehearsal ?? '' }
		};
	};
	let was = $state(untrack(now));
	let draft = $state(untrack(now));
	let busy = $state(false);
	let problem = $state('');
	$effect.pre(() => {
		if (!open) return;
		untrack(() => {
			was = now();
			draft = now();
			problem = '';
		});
	});
	const dirty = $derived(JSON.stringify(draft) !== JSON.stringify(was));
</script>

<Sheet
	bind:open
	title="Band on special services"
	subtitle="Nobody is emailed."
	side="right"
	size="tall"
	{dirty}
>
	<form
		id="band-special-form"
		method="POST"
		action="?/specialBand"
		use:enhance={() => {
			busy = true;
			problem = '';
			return async ({ update, result }) => {
				await update({ reset: false });
				if (result.type === 'success') open = false;
				if (result.type === 'failure') {
					problem = (result.data as { message?: string }).message ?? 'Could not save.';
				}
				busy = false;
			};
		}}
	>
		{#if problem}<Notice bad>{problem}</Notice>{/if}
		<FieldGroup label="Worship team">
			<BandCounts
				{jobs}
				bind:counts={draft.counts}
				bind:optional={draft.optional}
				bind:words={draft.words}
				{was}
				mine
			/>
		</FieldGroup>
	</form>
	{#snippet footer()}
		<Button type="button" variant="secondary" onclick={() => (open = false)}>Cancel</Button>
		<Button
			type="submit"
			form="band-special-form"
			disabled={!dirty}
			{busy}
			busyLabel="Saving"
			icon="check"
		>
			Save
		</Button>
	{/snippet}
</Sheet>
