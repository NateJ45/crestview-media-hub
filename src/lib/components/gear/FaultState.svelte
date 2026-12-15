<script lang="ts">
	// The three states of one fault as one segmented control: New, Looking into it, Fixed. Each
	// segment is an icon and a word (state is never colour alone, never red or green: GearState).
	// It posts the existing `?/state` action on /admin/faults; `action` is absolute so the /admin
	// Today sheet can use it too. A success toasts "Marked Fixed." with an Undo that sets the
	// state it had before. Works without script as a plain form post.
	import { busyEnhance, postAction } from '#lib/forms/enhance.js';
	import { FAULT_STATE_WORDS, FAULT_STATES, type FaultState } from '#lib/faults.js';
	import { toast } from '#lib/toast.svelte.js';
	import Icon from '../Icon.svelte';

	let {
		id,
		state: current,
		action = '/admin/faults?/state'
	}: {
		id: string;
		state: string;
		action?: string;
	} = $props();

	const icons = { new: 'alert', looking: 'search', fixed: 'check' } as const;
	let before = $state('');
	let picked = $state('');
	let busy = $state(false);
</script>

<form
	method="post"
	{action}
	class="states"
	aria-label="State of this fault"
	use:busyEnhance={{
		busy: (b) => (busy = b),
		before: (input) => {
			before = current;
			picked = String(input.formData.get('state') ?? '');
			if (picked === current) input.cancel();
		},
		after: (result) => {
			if (result.type !== 'success') return;
			const word = FAULT_STATE_WORDS[picked as FaultState];
			const back = before;
			toast.show({
				message: `Marked ${word}.`,
				tone: 'ok',
				undo: () => postAction(action, { id, state: back })
			});
		},
		toast: false
	}}
>
	<input type="hidden" name="id" value={id} />
	{#each FAULT_STATES as s (s)}
		<button
			type="submit"
			name="state"
			value={s}
			class="seg"
			aria-pressed={current === s}
			disabled={busy}
		>
			<Icon name={icons[s]} size={16} stroke={2.4} />
			<span>{FAULT_STATE_WORDS[s]}</span>
		</button>
	{/each}
</form>

<style>
	.states {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--s-h);
		width: 100%;
		min-width: 0;
		padding: var(--s-h);
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: var(--ring);
	}
	.seg {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: var(--s-1) var(--s-1h);
		min-width: 0;
		min-height: var(--btn-h);
		padding: var(--s-1) var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		text-align: center;
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--press),
			color var(--dur-1) var(--press);
	}
	.seg span {
		min-width: 0;
		text-wrap: balance;
		overflow-wrap: break-word;
	}
	.seg[aria-pressed='true'] {
		background: var(--sf);
		color: var(--acc);
		box-shadow: var(--e-1);
		font-weight: var(--w-bold);
	}
	.seg:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: focus ring width, as the board's old segments */
		outline-offset: 1px;
	}
	@media (min-width: 640px) {
		.states {
			width: auto;
			display: inline-grid;
			grid-template-columns: repeat(3, auto);
		}
		.seg {
			padding: var(--s-1) var(--s-3);
		}
	}
</style>
