<script lang="ts">
	// "Add a file" for this date, in the service page's panel: the worship documents' own upload
	// (`?/addFile`), offered only to someone who manages them.
	import { Button, Field, Hidden } from '#lib/components/ui/index.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { shortDate } from '#lib/team.js';
	import { kindName, WORSHIP_KINDS, type FileTarget } from '#lib/worship.js';

	let {
		date,
		services,
		ondone
	}: {
		date: string;
		/** The services on this date. With only one there is nothing to ask. */
		services: FileTarget[];
		ondone: () => void;
	} = $props();
	let addBusy = $state(false);
</script>

<form
	class="edit"
	method="post"
	action="?/addFile"
	enctype="multipart/form-data"
	use:busyEnhance={{
		busy: (b) => (addBusy = b),
		toast: true,
		after: (res) => {
			if (res.type === 'success') ondone();
		}
	}}
>
	<Field
		id="add-file"
		label="The file"
		hint="A PDF or a Word file, up to 10 MB, for {shortDate(
			date
		)}. The same file name on the same day replaces the one before."
	>
		{#snippet children(a)}
			<input class="input" type="file" name="file" accept=".pdf,.docx,.doc" required {...a} />
		{/snippet}
	</Field>
	{#if services.length === 1}
		<Hidden fields={{ service: services[0].key }} />
	{:else}
		<Field
			id="add-service"
			label="Service"
			type="select"
			name="service"
			value=""
			options={[
				{ value: '', label: 'Take it from the file' },
				...services.map((s) => ({ value: s.key, label: s.title }))
			]}
		/>
	{/if}
	<Field
		id="add-kind"
		label="What it is"
		type="select"
		name="kind"
		value=""
		options={[
			{ value: '', label: 'Take it from the file' },
			...WORSHIP_KINDS.map((k) => ({ value: k, label: kindName(k) }))
		]}
	/>
	<div class="buttons">
		<Button type="submit" size="sm" busy={addBusy}>Add the file</Button>
		<Button variant="quiet" size="sm" onclick={() => ondone()}>Cancel</Button>
	</div>
</form>

<style>
	.edit {
		display: grid;
		gap: var(--s-3);
	}
	.buttons {
		display: flex;
		gap: var(--s-2);
	}
</style>
