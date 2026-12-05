<script lang="ts">
	// "Stage message" for the live run's caller: one short plain line sent to ProPresenter's stage
	// display, and a Clear. Drawn only while the hub switch and the ProPresenter link are on, and
	// only for someone who can call (stage.send). It is the booth bridge's one write: nothing else
	// on the booth is changed from here. docs/DESIGN.md "Live Sunday".
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import Button from '../ui/Button.svelte';
	import Chip from '../ui/Chip.svelte';
	import Field from '../ui/Field.svelte';
	import Sheet from '../ui/Sheet.svelte';

	let open = $state(false);
	let available = $state(false);
	let max = $state(120);
	let current = $state<string | null>(null);
	let text = $state('');
	let busy = $state(false);
	let note = $state('');

	const allowed = $derived(!!page.data.myRoles && can(page.data.myRoles, 'stage.send'));

	onMount(async () => {
		if (!allowed) return;
		const res = await fetch('/live/stage', { headers: { accept: 'application/json' } }).catch(
			() => null
		);
		if (!res?.ok) return;
		const b = (await res.json().catch(() => null)) as {
			available?: boolean;
			max?: number;
			current?: { text: string } | null;
		} | null;
		available = !!b?.available;
		max = b?.max ?? 120;
		current = b?.current?.text ?? null;
	});

	async function act(op: 'send' | 'clear') {
		busy = true;
		note = '';
		const res = await fetch('/live/stage', {
			method: 'POST',
			headers: { 'content-type': 'application/json', accept: 'application/json' },
			body: JSON.stringify({ op, text })
		}).catch(() => null);
		const b = (await res?.json().catch(() => null)) as {
			message?: string;
			sent?: boolean;
			current?: { text: string } | null;
		} | null;
		busy = false;
		note = b?.message ?? 'That did not go through. Try again.';
		if (res?.ok && b) {
			current = b.current?.text ?? null;
			if (op === 'send' && b.sent) text = '';
		}
	}
</script>

{#if allowed && available}
	<Chip label="Stage message" icon="megaphone" selected={!!current} onclick={() => (open = true)} />
	<Sheet bind:open title="Stage message">
		<p>
			A short line for the stage display, for the people on stage. Plain words only; it stays up
			until you clear it.
		</p>
		<p class="now" aria-live="polite">
			{current ? `On the stage display now: ${current}` : 'Nothing is on the stage display.'}
		</p>
		<Field id="stage-text" label="Message" bind:value={text} {max} />
		<div class="row">
			<Button disabled={busy || !text.trim()} onclick={() => act('send')}>Send</Button>
			<Button variant="secondary" disabled={busy || !current} onclick={() => act('clear')}>
				Clear
			</Button>
		</div>
		{#if note}<p class="note" role="status">{note}</p>{/if}
	</Sheet>
{/if}

<style>
	p {
		margin: 0;
	}
	.now {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.note {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
