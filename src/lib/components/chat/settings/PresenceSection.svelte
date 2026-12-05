<script lang="ts">
	// Chat settings, presence section: the person's own Invisible choice (docs/REFERENCE.md "Team chat").
	// Self-contained so the full settings menu can reuse it as is. Kept in D1 through
	// POST /my/chat/presence `invisible` (never localStorage); while on, everyone sees "Offline".
	import { invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import { presence } from '#lib/chat-presence.svelte.js';
	import Field from '../../ui/Field.svelte';

	const uid = $props.id();
	const start = $derived(
		Boolean((page.data.chatMe as { invisible?: boolean } | undefined)?.invisible)
	);
	let on = $state(false);
	let busy = $state(false);
	let problem = $state<string | null>(null);

	$effect.pre(() => {
		on = start;
	});

	async function change(e: Event) {
		const want = (e.currentTarget as HTMLInputElement).checked;
		busy = true;
		problem = null;
		const ok = await presence.setInvisible(want);
		busy = false;
		if (!ok) {
			on = !want;
			problem = 'That did not save. Try again in a moment.';
			return;
		}
		on = want;
		await invalidate('chat:rooms');
	}
</script>

<section class="sec" aria-labelledby="{uid}-h">
	<h3 id="{uid}-h">Presence</h3>
	<Field
		id="{uid}-inv"
		type="checkbox"
		label="Invisible"
		hint="You show as offline to everyone. You can still read and post."
		checked={on}
		disabled={busy}
		onchange={change}
		error={problem}
	/>
</section>

<style>
	.sec {
		display: grid;
		gap: var(--s-2);
	}
	h3 {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
</style>
