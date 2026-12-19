<script lang="ts">
	// The Notes section of the service page: one note per team, yours first. A leader gets Change on
	// their own team's note only, in place (the server checks the team again).
	import { tick } from 'svelte';
	import { Button, Field } from '#lib/components/ui/index.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { expand } from '#lib/motion.js';
	import { NOTE_MAX, type TeamNote } from '#lib/service-files.js';

	let { notes }: { notes: TeamNote[] } = $props();

	let editing = $state<string | null>(null);
	let saving = $state(false);
	let draft = $state('');

	/** The section's Add: opens the first of your teams with no note yet. */
	export function add() {
		const n = notes.find((x) => x.edit && !x.note);
		if (n) change(n);
	}
	async function change(n: TeamNote) {
		editing = n.key;
		draft = n.note;
		await tick();
		document.getElementById(`note-${n.key}`)?.focus();
	}
	/** Closes the form and puts focus back on the button that opened it. */
	async function close(key: string) {
		editing = null;
		await tick();
		document.querySelector<HTMLElement>(`[data-edit="${key}"]`)?.focus();
	}
</script>

<ul class="rows">
	{#each notes as n (n.key)}
		<li>
			<span class="name">{n.label}</span>
			<span class="val" class:unset={!n.note}>{n.note || 'No note yet'}</span>
			{#if n.edit && editing !== n.key}
				<span class="act">
					<Button variant="quiet" size="sm" data-edit={n.key} onclick={() => change(n)}>
						{n.note ? 'Change' : 'Add a note'}<span class="visually-hidden">
							{n.label}
						</span>
					</Button>
				</span>
			{/if}
			{#if n.edit && editing === n.key}
				<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
				<form
					class="edit"
					method="post"
					action="?/note"
					onkeydown={(e) => {
						if (e.key === 'Escape') close(n.key);
					}}
					transition:expand
					use:busyEnhance={{
						busy: (b) => (saving = b),
						toast: true,
						after: (res) => {
							if (res.type === 'success') close(n.key);
						}
					}}
				>
					<input type="hidden" name="team" value={n.edit.team} />
					<input type="hidden" name="serviceId" value={n.edit.serviceId} />
					<input type="hidden" name="version" value={n.edit.version} />
					<Field
						label="Note, {n.label}"
						hideLabel
						id="note-{n.key}"
						name="note"
						type="textarea"
						rows={3}
						maxlength={NOTE_MAX}
						bind:value={draft}
						hint="Up to {NOTE_MAX} characters. Leave it empty to clear the note."
					/>
					<div class="buttons">
						<Button type="submit" size="sm" busy={saving}>Save</Button>
						<Button variant="quiet" size="sm" onclick={() => close(n.key)}>Cancel</Button>
					</div>
				</form>
			{/if}
		</li>
	{/each}
</ul>

<style>
	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rows > li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 0 var(--s-3);
		min-height: var(--row-table);
		padding: var(--s-1) 0;
		border-top: 1px solid var(--ln);
	}
	.rows > li:first-child {
		border-top: 0;
	}
	.name {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.val {
		grid-column: 1 / -1;
		grid-row: 2;
		font-size: var(--t-base);
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
	.val.unset {
		color: var(--ink3);
	}
	.act {
		margin-inline-end: calc(var(--s-4) * -1);
	}
	.edit {
		grid-column: 1 / -1;
		display: grid;
		gap: var(--s-2);
		padding-block: var(--s-2);
	}
	.buttons {
		display: flex;
		gap: var(--s-2);
	}
</style>
