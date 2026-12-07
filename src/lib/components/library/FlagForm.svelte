<script lang="ts">
	import { churchDay } from '#lib/church-clock.js';
	// "Checked <date>" and "Flag as out of date" on one document. The flag is in-app only: it
	// goes on the coordinators' list (Needs you) and nobody is emailed. One flag per person
	// until a coordinator answers it. The note is optional and short.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button, Field } from '#lib/components/ui/index.js';
	import { datedWords } from '#lib/library.js';

	let { checkedAt = '', flagged = false }: { checkedAt?: string; flagged?: boolean } = $props();

	let asking = $state(false);
	let busy = $state(false);
	let note = $state('');
	let done = $state(false);
	const sent = $derived(flagged || done);
</script>

<div class="fresh">
	{#if checkedAt}<p class="line">Checked {datedWords(churchDay(checkedAt))}</p>{/if}
	{#if sent}
		<p class="line">You flagged this as out of date. The leaders will check it.</p>
	{:else if asking}
		<form
			method="POST"
			action="?/flag"
			use:busyEnhance={{
				toast: true,
				busy: (b) => (busy = b),
				after: (r) => {
					if (r.type === 'success') done = true;
				}
			}}
		>
			<Field
				id="flag-note"
				label="What looks wrong? (optional)"
				name="note"
				maxlength={200}
				autocomplete="off"
				bind:value={note}
			/>
			<div class="act">
				<Button type="submit" size="sm" {busy}>Flag it</Button>
				<Button type="button" size="sm" variant="quiet" onclick={() => (asking = false)}>
					Cancel
				</Button>
			</div>
		</form>
	{:else}
		<Button
			type="button"
			size="sm"
			variant="secondary"
			icon="alert"
			onclick={() => (asking = true)}
		>
			Flag as out of date
		</Button>
	{/if}
</div>

<style>
	.fresh {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-2);
		margin-top: var(--s-3);
	}
	.line {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	form {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		width: 100%;
		max-width: 28rem;
	}
	.act {
		display: flex;
		gap: var(--s-2);
	}
</style>
