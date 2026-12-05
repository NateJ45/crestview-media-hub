<script lang="ts">
	// "Give something": what kind, which one, who, an optional gentle date and a word with it
	// (docs/REFERENCE.md "Assigned learning"). The server re-checks everything; this only presents.
	import { enhance } from '$app/forms';
	import { tick } from 'svelte';
	import { Button, Chip, ChipRow, Field } from '#lib/components/ui/index.js';
	import Hidden from '#lib/components/ui/Hidden.svelte';
	import { ASSIGN_KINDS, KIND_WORDS, NOTE_MAX, type AssignKind } from '#lib/learning-assign.js';

	let {
		things,
		people,
		today,
		message
	}: {
		things: { kind: AssignKind; ref: string; title: string }[];
		people: string[];
		today: string;
		message?: string;
	} = $props();

	let kind = $state<AssignKind>('course');
	let ref = $state('');
	let due = $state('');
	let note = $state('');
	let q = $state('');
	let picked = $state<string[]>([]);
	let busy = $state(false);

	const options = $derived(
		things.filter((t) => t.kind === kind).map((t) => ({ value: t.ref, label: t.title }))
	);
	// Keep the choice valid when the kind changes.
	$effect(() => {
		if (!options.some((o) => o.value === ref)) ref = options[0]?.value ?? '';
	});
	const shown = $derived(people.filter((n) => n.toLowerCase().includes(q.trim().toLowerCase())));

	function toggle(name: string, on: boolean) {
		picked = on ? [...new Set([...picked, name])] : picked.filter((n) => n !== name);
	}
</script>

<form
	method="POST"
	action="?/give"
	class="stack"
	use:enhance={() => {
		busy = true;
		return async ({ result, update }) => {
			await update({ reset: false });
			busy = false;
			if (result.type === 'success') {
				picked = [];
				note = '';
				due = '';
				await tick();
			}
		};
	}}
>
	<fieldset class="group">
		<legend class="adm-meta">What kind of thing</legend>
		<ChipRow label="What kind of thing">
			{#each ASSIGN_KINDS as k (k)}
				<Chip label={KIND_WORDS[k]} selected={kind === k} onclick={() => (kind = k)} />
			{/each}
		</ChipRow>
	</fieldset>
	<Hidden fields={{ kind }} />
	<Field type="select" id="al-ref" name="ref" label={KIND_WORDS[kind]} bind:value={ref} {options} />
	<Field type="search" id="al-q" label="Find someone" bind:value={q} />
	<fieldset class="group people">
		<legend class="adm-meta">Who ({picked.length} chosen)</legend>
		{#each people as name (name)}
			<div hidden={!shown.includes(name)}>
				<Field
					type="checkbox"
					id={`al-p-${name}`}
					name="to"
					value={name}
					label={name}
					checked={picked.includes(name)}
					onchange={(e: Event) => toggle(name, (e.currentTarget as HTMLInputElement).checked)}
				/>
			</div>
		{/each}
	</fieldset>
	<Field
		type="date"
		id="al-due"
		name="due"
		label="By"
		optional
		hint="A gentle date, never a deadline."
		min={today}
		bind:value={due}
	/>
	<Field
		type="textarea"
		id="al-note"
		name="note"
		label="A word with it"
		optional
		max={NOTE_MAX}
		bind:value={note}
	/>
	{#if message}<p class="adm-meta" role="status">{message}</p>{/if}
	<div>
		<Button type="submit" {busy} busyLabel="Giving" disabled={!picked.length || !ref}>
			Give it
		</Button>
	</div>
</form>

<style>
	.stack {
		display: grid;
		gap: var(--s-4);
	}
	.group {
		border: 0;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.people {
		max-height: 16rem;
		overflow: auto;
		padding-right: var(--s-2);
	}
</style>
