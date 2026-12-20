<script lang="ts">
	// "Move" a worship file to another date, service or kind (`?/fileMove`, worship.manage). The
	// service choices follow the date picked: a special service is on one date, so another date
	// drops it. Used in the service page's panel and in Switches' panel.
	import { Button, Field, Hidden } from '#lib/components/ui/index.js';
	import { kindName, WORSHIP_KINDS, type FileTarget } from '#lib/worship.js';
	import { serviceChoices, type ListFile } from '#lib/worship-files.js';
	import { postFile } from './file-post.js';

	let { file, targets, ondone }: { file: ListFile; targets: FileTarget[]; ondone: () => void } =
		$props();

	// svelte-ignore state_referenced_locally
	let sunday = $state(file.sunday);
	// svelte-ignore state_referenced_locally
	let service = $state(file.target || file.service);
	// svelte-ignore state_referenced_locally
	let kind = $state(file.kind as string);
	let busy = $state(false);
	const options = $derived(serviceChoices(sunday, targets, file));
	$effect(() => {
		if (!options.some((o) => o.value === service)) service = file.service;
	});

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		const ok = await postFile('?/fileMove', new FormData(e.currentTarget as HTMLFormElement));
		busy = false;
		if (ok) ondone();
	}
</script>

<form class="move" method="post" action="?/fileMove" onsubmit={submit}>
	<Hidden fields={{ id: file.id }} />
	<Field id="mv-sunday" label="Date" type="date" name="sunday" bind:value={sunday} required />
	<Field
		id="mv-service"
		label="Service"
		type="select"
		name="service"
		bind:value={service}
		{options}
	/>
	<Field
		id="mv-kind"
		label="What it is"
		type="select"
		name="kind"
		bind:value={kind}
		options={WORSHIP_KINDS.map((k) => ({ value: k, label: kindName(k) }))}
	/>
	<div class="buttons">
		<Button type="submit" size="sm" {busy}>Save</Button>
		<Button variant="quiet" size="sm" onclick={() => ondone()}>Cancel</Button>
	</div>
</form>

<style>
	.move {
		display: grid;
		gap: var(--s-3);
	}
	.buttons {
		display: flex;
		gap: var(--s-2);
	}
</style>
