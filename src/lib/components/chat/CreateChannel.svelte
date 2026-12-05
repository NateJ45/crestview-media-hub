<script lang="ts">
	// "Create a room" from a rail category's +: a name and where it goes. It posts to the existing
	// `room` action on /my/chat/manage (`createRoom` in server/chat.ts re-checks who may make a room
	// where: leaders anywhere, a team lead in their own team), then opens the new room. The places
	// offered are the viewer's own `mayCreate` list, so nobody is shown a choice they cannot use;
	// the server is still the one that decides.
	import { goto, invalidate } from '$app/navigation';
	import { deserialize } from '$app/forms';
	import { roomHref } from '#lib/chat-ui.js';
	import { TEAM_LABELS, type TeamId } from '#lib/teams.js';
	import Button from '../ui/Button.svelte';
	import Field from '../ui/Field.svelte';
	import Sheet from '../ui/Sheet.svelte';

	let {
		open = $bindable(false),
		mayCreate,
		place = $bindable<TeamId | 'everyone' | ''>('')
	}: {
		open?: boolean;
		mayCreate: (TeamId | 'everyone')[];
		/** The category whose + was pressed; the first allowed place when empty. */
		place?: TeamId | 'everyone' | '';
	} = $props();

	const uid = $props.id();
	let title = $state('');
	let where = $state('');
	let problem = $state<string | null>(null);
	let busy = $state(false);

	const options = $derived(
		mayCreate.map((p) => ({
			value: p,
			label: p === 'everyone' ? 'Everyone (the whole team)' : `${TEAM_LABELS[p]} team`
		}))
	);

	$effect(() => {
		if (open) {
			title = '';
			problem = null;
			where = place && mayCreate.includes(place) ? place : (mayCreate[0] ?? '');
		}
	});

	async function make(e: SubmitEvent) {
		e.preventDefault();
		if (busy) return;
		busy = true;
		problem = null;
		const fd = new FormData();
		fd.set('title', title);
		fd.set('team', where);
		try {
			const res = await fetch('/my/chat/manage?/room', {
				method: 'POST',
				body: fd,
				headers: { 'x-sveltekit-action': 'true' }
			});
			const r = deserialize(await res.text());
			if (r.type === 'success' && typeof r.data?.id === 'string') {
				open = false;
				await invalidate('chat:rooms');
				await goto(roomHref(r.data.id));
			} else if (r.type === 'failure') {
				problem = String(r.data?.problem ?? 'That room could not be made.');
			} else {
				problem = 'That room could not be made.';
			}
		} catch {
			problem = 'No connection. Try again in a moment.';
		} finally {
			busy = false;
		}
	}
</script>

<Sheet bind:open title="Create a room" subtitle="Leaders can read every room." width="narrow">
	<form id="{uid}-f" class="form" onsubmit={make}>
		<Field
			id="{uid}-t"
			label="Room name"
			bind:value={title}
			placeholder="For example: Lighting"
			maxlength={40}
			autocomplete="off"
			error={problem}
		/>
		{#if options.length > 1}
			<Field id="{uid}-w" label="Where it goes" type="select" bind:value={where} {options} />
		{:else if options.length}
			<p class="where">In <strong>{options[0].label}</strong></p>
		{/if}
	</form>
	{#snippet footer()}
		<Button variant="secondary" onclick={() => (open = false)}>Cancel</Button>
		<Button type="submit" form="{uid}-f" disabled={busy || !title.trim()}>Create room</Button>
	{/snippet}
</Sheet>

<style>
	.form {
		display: grid;
		gap: var(--s-4);
	}
	.where {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.where strong {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
</style>
