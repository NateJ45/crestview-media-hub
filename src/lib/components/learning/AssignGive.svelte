<script lang="ts">
	// "Give something": what kind, which one, who, an optional gentle date and a word with it
	// (docs/REFERENCE.md "Assigned learning"). The server re-checks everything; this only presents.
	import { enhance } from '$app/forms';
	import { tick } from 'svelte';
	import { Button, Chip, ChipRow, Field, Sheet } from '#lib/components/ui/index.js';
	import Hidden from '#lib/components/ui/Hidden.svelte';
	import { toast } from '#lib/toast.svelte.js';
	import { ASSIGN_KINDS, KIND_WORDS, NOTE_MAX, type AssignKind } from '#lib/learning-assign.js';

	let {
		things,
		people,
		today,
		open = $bindable(false),
		base = '',
		start
	}: {
		things: { kind: AssignKind; ref: string; title: string }[];
		people: string[];
		today: string;
		/** Whether the sheet is open (the header's "Give learning" opens it). */
		open?: boolean;
		/** The page whose action answers (Team training posts to its own page, so the default is the page itself). */
		base?: string;
		/** A thing to start on, from a course's or guide's "Assign" button (?give=kind:ref). */
		start?: { kind: AssignKind; ref: string } | null;
	} = $props();
	let problem = $state('');

	let kind = $state<AssignKind>('course');
	let ref = $state('');
	let due = $state('');
	let note = $state('');
	let q = $state('');
	let picked = $state<string[]>([]);
	let busy = $state(false);

	// A course's or guide's "Assign" opens the sheet on that thing (once, when it is in the list).
	let started = false;
	$effect(() => {
		if (started || !start) return;
		if (!things.some((t) => t.kind === start.kind && t.ref === start.ref)) return;
		started = true;
		kind = start.kind;
		ref = start.ref;
	});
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

<Sheet bind:open title="Give learning" side="right" size="tall">
	<form
		id="assign-give"
		method="POST"
		action="{base}?/give"
		class="stack"
		use:enhance={() => {
			busy = true;
			problem = '';
			return async ({ result, update }) => {
				await update({ reset: false });
				busy = false;
				if (result.type === 'failure') problem = String(result.data?.message ?? '');
				if (result.type === 'success') {
					toast.show({ message: String(result.data?.message ?? 'Given.'), tone: 'ok' });
					open = false;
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
		<Field
			type="select"
			id="al-ref"
			name="ref"
			label={KIND_WORDS[kind]}
			bind:value={ref}
			{options}
		/>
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
		{#if problem}<p class="adm-meta" role="alert">{problem}</p>{/if}
	</form>
	{#snippet footer()}
		<Button
			type="submit"
			form="assign-give"
			full
			{busy}
			busyLabel="Giving"
			disabled={!picked.length || !ref}
		>
			Give it
		</Button>
	{/snippet}
</Sheet>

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
