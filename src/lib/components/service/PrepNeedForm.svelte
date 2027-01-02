<script lang="ts">
	// Add or change one thing we need for this date (Sunday prep: `?/prepSave`, prep.manage), in the
	// service page's panel. "Remove" waits here too and offers the thing back in a toast. The date
	// is the page's own, so there is no date to pick. Nothing is emailed or pushed to anyone.
	import { serviceName } from '#lib/catalog.js';
	import { Button, Field, Hidden } from '#lib/components/ui/index.js';
	import { busyEnhance, postAction } from '#lib/forms/enhance.js';
	import { defaultDue, PREP_PROBLEM_WORDS } from '#lib/prep.js';
	import type { FilesNeed } from '#lib/service-files.js';
	import { toast } from '#lib/toast.svelte.js';
	import PanelFoot from './PanelFoot.svelte';

	let {
		date,
		need = null,
		services,
		ondone
	}: { date: string; need?: FilesNeed | null; services: string[]; ondone: () => void } = $props();

	// svelte-ignore state_referenced_locally
	const [d0, t0] = (need?.dueAt || defaultDue(date)).split('T');
	// svelte-ignore state_referenced_locally
	let what = $state(need?.what ?? '');
	// svelte-ignore state_referenced_locally
	let from = $state(need?.from ?? '');
	// svelte-ignore state_referenced_locally
	let service = $state(need?.service ?? '');
	let dueDate = $state(d0);
	let dueTime = $state(t0 || '17:00');
	let busy = $state(false);
	const dueAt = $derived(dueDate && dueTime ? `${dueDate}T${dueTime}` : '');
	const problem = PREP_PROBLEM_WORDS;

	async function remove() {
		if (!need) return;
		const id = need.id;
		busy = true;
		try {
			await postAction(`?/prepArchive&id=${id}`, {});
			toast.show({
				message: `Removed ${need.what}.`,
				undo: () => postAction(`?/prepRestore&id=${id}`, {})
			});
			ondone();
		} catch (e) {
			toast.show({ message: e instanceof Error ? e.message : problem.missing, tone: 'error' });
		}
		busy = false;
	}
</script>

<form
	id="need-form"
	class="need"
	method="post"
	action={need ? `?/prepSave&id=${need.id}` : '?/prepSave'}
	use:busyEnhance={{
		busy: (b) => (busy = b),
		toast: true,
		success: need ? 'Saved.' : 'Added to the list.',
		reset: false,
		after: (res) => {
			if (res.type === 'success') ondone();
		}
	}}
>
	<Hidden fields={{ sunday: date, dueAt }} />
	<Field
		label="What do you need?"
		id="need-what"
		name="what"
		bind:value={what}
		hint="Like: Sermon slides"
	/>
	<Field
		label="Who is it from?"
		id="need-from"
		name="from"
		bind:value={from}
		hint="A role or a first name, like Preacher or Sam. No emails or numbers."
	/>
	{#if services.length > 1}
		<Field
			label="Which service"
			id="need-service"
			name="service"
			type="select"
			options={[
				{ value: '', label: 'Every service' },
				...services.map((c) => ({ value: c, label: serviceName(c) }))
			]}
			bind:value={service}
		/>
	{:else}
		<Hidden fields={{ service }} />
	{/if}
	<div class="pair">
		<Field label="Due day" id="need-due-date" type="date" bind:value={dueDate} />
		<Field label="Due time" id="need-due-time" type="time" bind:value={dueTime} />
	</div>
	{#if need}
		<div>
			<Button variant="quiet" size="sm" disabled={busy} onclick={remove}>
				Remove this from the list
			</Button>
		</div>
	{/if}
</form>
<PanelFoot>
	<Button variant="quiet" onclick={() => ondone()}>Cancel</Button>
	<Button type="submit" form="need-form" {busy}>Save</Button>
</PanelFoot>

<style>
	.need {
		display: grid;
		gap: var(--s-3);
	}
	.pair {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: var(--s-3);
		align-items: start;
	}
</style>
