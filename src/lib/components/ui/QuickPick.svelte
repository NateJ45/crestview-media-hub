<script lang="ts">
	// Two to four short choices side by side, saved the moment one is pressed (DESIGN.md "Quick
	// controls"): a job's level, On rota or not, Member or Leader. Plain buttons, not radios, because
	// an arrow key must never save: Tab or the arrows move between them, Enter or Space picks.
	// The parent owns saving (`quickSave`) and hands back the new `value`; `busy` while it is on its
	// way. For a filter or a view switch use `Segmented`; for five choices or long words `QuickSelect`.
	type Option = { value: string; label: string; off?: boolean };
	let {
		options,
		value,
		label,
		busy = false,
		onpick
	}: {
		/** `off`: shown but not pressable (it could not be saved). */
		options: readonly Option[];
		value: string;
		/** What is being chosen, and whose: "Sam on Sound". Spoken, not drawn. */
		label: string;
		busy?: boolean;
		onpick: (value: string) => void;
	} = $props();

	function arrows(e: KeyboardEvent) {
		const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
		if (!step) return;
		const all = [...(e.currentTarget as HTMLElement).querySelectorAll('button')];
		const at = all.indexOf(document.activeElement as HTMLButtonElement);
		e.preventDefault();
		all[(at + step + all.length) % all.length]?.focus();
	}
</script>

<div class="qp" role="group" aria-label={label} aria-busy={busy} onkeydown={arrows}>
	{#each options as o (o.value)}
		<button
			type="button"
			aria-pressed={o.value === value}
			aria-disabled={o.off && o.value !== value ? 'true' : undefined}
			onclick={() => !busy && !o.off && o.value !== value && onpick(o.value)}
		>
			{o.label}
		</button>
	{/each}
</div>

<style>
	.qp {
		display: inline-flex;
		flex-wrap: wrap;
		gap: var(--s-h);
		padding: var(--s-h);
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: var(--ring);
	}
	button {
		flex: 1 0 auto;
		min-height: var(--btn-h-sm);
		padding: 0 var(--s-2h);
		border: 0;
		border-radius: var(--r-xs);
		background: transparent;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		white-space: nowrap;
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--press),
			color var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		button:hover:not([aria-pressed='true'], [aria-disabled]) {
			background: color-mix(in srgb, var(--sf) 60%, transparent);
			color: var(--ink);
		}
	}
	button[aria-pressed='true'] {
		background: var(--sf);
		box-shadow: var(--ring);
		color: var(--ink);
		font-weight: var(--w-semi);
		cursor: default;
	}
	button[aria-disabled] {
		color: var(--ink3);
		cursor: not-allowed;
	}
	.qp[aria-busy='true'] button {
		cursor: progress;
	}
	@media (forced-colors: active) {
		button[aria-pressed='true'] {
			outline: 2px solid;
			outline-offset: -2px;
		}
	}
</style>
