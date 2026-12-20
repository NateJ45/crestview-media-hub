<script lang="ts">
	// One field in a narrow sheet: a room's name or topic, or a group conversation's name. It posts
	// to the room page's own `rename` or `topic` action (server/chat.ts re-checks who may change
	// what), then refreshes the rail and the room.
	import { invalidate } from '$app/navigation';
	import { reloadPage } from '#lib/reload.js';
	import { deserialize } from '$app/forms';
	import Button from '../ui/Button.svelte';
	import Field from '../ui/Field.svelte';
	import Sheet from '../ui/Sheet.svelte';

	let {
		open = $bindable(false),
		room,
		what,
		value = ''
	}: {
		open?: boolean;
		room: string;
		what: 'rename' | 'topic' | 'rename-dm';
		value?: string;
	} = $props();

	const uid = $props.id();
	let text = $state('');
	let problem = $state<string | null>(null);
	let busy = $state(false);
	const words = $derived(
		what === 'topic'
			? {
					title: 'Edit the topic',
					label: 'Topic',
					max: 120,
					save: 'Save topic',
					hint: 'One line under the room name. Leave it empty for none.'
				}
			: what === 'rename-dm'
				? {
						title: 'Name this conversation',
						label: 'Name',
						max: 40,
						save: 'Save name',
						hint: 'Leave it empty to show everyone’s first names.'
					}
				: { title: 'Rename this room', label: 'Room name', max: 40, save: 'Save name', hint: '' }
	);

	$effect(() => {
		if (open) {
			text = value;
			problem = null;
		}
	});

	async function save(e: SubmitEvent) {
		e.preventDefault();
		if (busy) return;
		busy = true;
		problem = null;
		const fd = new FormData();
		fd.set(what === 'topic' ? 'topic' : 'name', text);
		try {
			const action = what === 'topic' ? 'topic' : 'rename';
			const res = await fetch(`/my/chat/r/${encodeURIComponent(room)}?/${action}`, {
				method: 'POST',
				body: fd,
				headers: { 'x-sveltekit-action': 'true' }
			});
			const r = deserialize(await res.text());
			if (r.type === 'success') {
				open = false;
				await invalidate('chat:rooms');
				await reloadPage();
			} else if (r.type === 'failure') problem = String(r.data?.message ?? 'That did not save.');
			else problem = 'That did not save.';
		} catch {
			problem = 'No connection. Try again in a moment.';
		} finally {
			busy = false;
		}
	}
</script>

<Sheet bind:open title={words.title} width="narrow">
	<form id="{uid}-f" class="form" onsubmit={save}>
		<Field
			id="{uid}-t"
			label={words.label}
			bind:value={text}
			maxlength={words.max}
			autocomplete="off"
			hint={words.hint || undefined}
			error={problem}
		/>
	</form>
	{#snippet footer()}
		<Button variant="secondary" onclick={() => (open = false)}>Cancel</Button>
		<Button type="submit" form="{uid}-f" disabled={busy}>{words.save}</Button>
	{/snippet}
</Sheet>

<style>
	.form {
		display: grid;
		gap: var(--s-4);
	}
</style>
