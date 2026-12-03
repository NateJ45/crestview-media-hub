<script lang="ts">
	// "Say thanks": a button that opens one sheet (reason tiles and an optional short note) and
	// posts to /admin/thanks. Mount it for one person (`to`) or for everyone who served a
	// Sunday (`team`, the server works out who). Coordinators only; the route checks again.
	import { invalidateAll } from '$app/navigation';
	import Icon from '../Icon.svelte';
	import { Button, Field, Sheet } from '../ui/index.js';
	import { reasonInfo, THANKS_NOTE_MAX, THANKS_REASONS } from '#lib/thanks.js';
	import { toast } from '#lib/toast.svelte.js';

	let {
		to = [],
		team = false,
		sunday = '',
		label,
		heading,
		who,
		variant = 'secondary',
		size = 'sm'
	}: {
		/** Rota names, for one person. */
		to?: string[];
		/** Everyone who served `sunday`. */
		team?: boolean;
		sunday?: string;
		label: string;
		heading: string;
		/** Who will get it, in words. */
		who: string;
		variant?: 'primary' | 'secondary' | 'quiet';
		size?: 'sm' | 'md';
	} = $props();

	const uid = $props.id();
	let open = $state(false);
	let reason = $state('');
	let note = $state('');
	let busy = $state(false);
	let problem = $state('');

	async function send(e: SubmitEvent) {
		e.preventDefault();
		if (!reason) {
			problem = 'Choose what the thanks is for.';
			return;
		}
		busy = true;
		problem = '';
		try {
			const r = await fetch('/admin/thanks', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ to, team, sunday, reason, note })
			});
			const body = (await r.json()) as { message?: string };
			if (!r.ok) problem = body.message ?? 'That did not send. Try again.';
			else {
				open = false;
				reason = '';
				note = '';
				toast.show({ message: body.message ?? 'Thanks sent.', tone: 'ok' });
				await invalidateAll();
			}
		} catch {
			problem = 'That did not send. Check the connection and try again.';
		}
		busy = false;
	}
</script>

<Button {variant} {size} icon="heart" onclick={() => (open = true)}>{label}</Button>

<Sheet bind:open title={heading}>
	<form id="thanks-{uid}" onsubmit={send} class="thanks">
		<p class="who">{who} Only they and the leaders see it. Nothing is emailed.</p>
		<fieldset>
			<legend>What for?</legend>
			<div class="tiles">
				{#each THANKS_REASONS as r (r.id)}
					<label class="tile" class:on={reason === r.id}>
						<input type="radio" name="reason-{uid}" value={r.id} bind:group={reason} />
						<Icon name={reason === r.id ? 'check' : reasonInfo(r.id).icon} size={20} />
						<span>{r.label}</span>
					</label>
				{/each}
			</div>
		</fieldset>
		<Field
			label="A short note (optional)"
			id="note-{uid}"
			type="textarea"
			rows={2}
			maxlength={THANKS_NOTE_MAX}
			bind:value={note}
		/>
		{#if problem}<p class="note-bad" role="alert">{problem}</p>{/if}
		<div class="row">
			<Button type="submit" icon="heart" {busy}>Send thanks</Button>
			<Button variant="quiet" onclick={() => (open = false)}>Cancel</Button>
		</div>
	</form>
</Sheet>

<style>
	.thanks {
		display: grid;
		gap: var(--s-4);
		min-width: min(100%, 28rem);
	}
	.who {
		margin: 0;
		color: var(--ink2);
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		margin-bottom: var(--s-2);
		font-weight: var(--w-semi);
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
		grid-auto-rows: 1fr;
		gap: var(--s-2);
	}
	.tile {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: 3.5rem;
		padding: var(--s-2) var(--s-3);
		border: 2px solid var(--ln);
		border-radius: var(--r-sm);
		cursor: pointer;
		font-weight: var(--w-semi);
		transition:
			border-color var(--dur-2) var(--ease-out),
			background var(--dur-2) var(--ease-out);
	}
	.tile.on {
		border-color: var(--acc);
		background: var(--accbg);
	}
	.tile:focus-within {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	input {
		position: absolute;
		opacity: 0;
		width: 1px;
		height: 1px;
	}
	.row {
		display: flex;
		gap: var(--s-3);
	}
</style>
