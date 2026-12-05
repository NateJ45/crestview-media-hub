<script lang="ts">
	// The one confirm (DESIGN.md "Phone kit", "Confirm"). The title is the verb and the thing
	// ("Archive Sam's request"), the body one or two sentences on what happens and the way back,
	// and the confirm button repeats the title's verb. Cancel takes focus, so Enter is safe.
	// A bottom sheet on a phone, a 26rem centred dialog from 1024px. `tone="danger"` only for
	// something that cannot be undone.
	import type { Snippet } from 'svelte';
	import Sheet from './Sheet.svelte';
	import Button from './Button.svelte';

	let {
		open = $bindable(false),
		title,
		body,
		rows = [],
		confirmLabel,
		cancelLabel = 'Cancel',
		tone = 'primary',
		busy = false,
		busyLabel,
		onconfirm,
		oncancel,
		children,
		from = null
	}: {
		open?: boolean;
		title: string;
		/** What happens and the way back ("You can find it under Archived."). */
		body?: string;
		/** Up to four summary rows under the sentence (who, when, how many). */
		rows?: { label: string; value: string }[];
		confirmLabel: string;
		cancelLabel?: string;
		tone?: 'primary' | 'danger';
		/** The action is running: both buttons hold, the sheet stays open. */
		busy?: boolean;
		busyLabel?: string;
		/** The page closes the sheet itself when the action has worked (`open = false`). */
		onconfirm: () => void;
		oncancel?: () => void;
		/** Extra content under the rows (rare: a choice the confirm needs). */
		children?: Snippet;
		from?: HTMLElement | null;
	} = $props();

	let cancel = $state<HTMLDivElement>();
	// Cancel is the default focus: the dialog would otherwise focus its Close button.
	$effect(() => {
		if (open) queueMicrotask(() => cancel?.querySelector<HTMLElement>('button')?.focus());
	});
	function no() {
		oncancel?.();
		open = false;
	}
</script>

<Sheet bind:open {title} {from} width="narrow">
	{#if body}<p class="body">{body}</p>{/if}
	{#if rows.length}
		<dl class="rows">
			{#each rows.slice(0, 4) as r (r.label)}
				<div>
					<dt>{r.label}</dt>
					<dd>{r.value}</dd>
				</div>
			{/each}
		</dl>
	{/if}
	{@render children?.()}
	{#snippet footer()}
		<div class="pair" bind:this={cancel}>
			<Button variant="secondary" size="lg" disabled={busy} onclick={no}>{cancelLabel}</Button>
			<Button
				variant={tone === 'danger' ? 'danger' : 'primary'}
				size="lg"
				{busy}
				{busyLabel}
				onclick={onconfirm}
			>
				{confirmLabel}
			</Button>
		</div>
	{/snippet}
</Sheet>

<style>
	.body {
		margin: 0;
		color: var(--ink2);
	}
	.rows {
		margin: 0;
		display: grid;
		border-radius: var(--r-sm);
		background: var(--sf2);
		padding: var(--s-1) var(--s-3);
	}
	.rows div {
		display: flex;
		justify-content: space-between;
		/* The small label and the bolder value share one baseline. */
		align-items: baseline;
		gap: var(--s-4);
		padding: var(--s-2) 0;
	}
	.rows div + div {
		border-top: 1px solid var(--ln);
	}
	dt {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	dd {
		margin: 0;
		font-weight: var(--w-semi);
		text-align: right;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	/* Equal halves; when the two labels cannot share a line they stack, confirm at the bottom. */
	.pair {
		flex: 1 1 100%;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-3);
	}
	.pair > :global(.btn) {
		flex: 1 1 0;
		min-width: max-content;
	}
	@media (min-width: 1024px) {
		.pair {
			justify-content: flex-end;
		}
		.pair > :global(.btn) {
			flex: 0 1 auto;
		}
	}
</style>
