<script lang="ts">
	// A setting with a few worded choices, one chosen (DESIGN.md "Settings groups and rows"): a
	// radio group drawn as rows inside a `SettingsGroup`, each a mark, a name and one line on
	// what it means. Picking one calls `onpick`; the caller saves it (or asks first with a
	// `ConfirmSheet`) and passes the new `value` back, so the mark only moves once it is true.
	// Arrow keys move between choices, Space or Enter picks.
	type Choice = { value: string; label: string; hint?: string };

	let {
		choices,
		value,
		legend,
		disabled = false,
		onpick
	}: {
		choices: Choice[];
		/** The chosen one. */
		value: string;
		/** Names the group for a screen reader ("Phone notices"). */
		legend: string;
		disabled?: boolean;
		onpick: (value: string) => void;
	} = $props();

	let group = $state<HTMLDivElement>();
	function keys(e: KeyboardEvent, i: number) {
		const step =
			e.key === 'ArrowDown' || e.key === 'ArrowRight'
				? 1
				: e.key === 'ArrowUp' || e.key === 'ArrowLeft'
					? -1
					: 0;
		if (!step) return;
		e.preventDefault();
		const all = group?.querySelectorAll<HTMLButtonElement>('button') ?? [];
		all[(i + step + all.length) % all.length]?.focus();
	}
</script>

<div class="rows" role="radiogroup" aria-label={legend} bind:this={group}>
	{#each choices as c, i (c.value)}
		<button
			type="button"
			role="radio"
			class="choice"
			aria-checked={c.value === value}
			tabindex={c.value === value ? 0 : -1}
			{disabled}
			onclick={() => c.value !== value && onpick(c.value)}
			onkeydown={(e) => keys(e, i)}
		>
			<span class="mark" aria-hidden="true"></span>
			<span class="words">
				<span class="name">{c.label}</span>
				{#if c.hint}<span class="hint">{c.hint}</span>{/if}
			</span>
		</button>
	{/each}
</div>

<style>
	.rows {
		display: grid;
	}
	.choice + .choice {
		border-top: 1px solid var(--ln);
	}
	.choice {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--s-3);
		align-items: start;
		width: 100%;
		min-height: var(--row-list);
		padding: var(--s-3) var(--card-pad);
		border: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.choice:active {
		transform: none;
	}
	.choice:disabled {
		cursor: progress;
	}
	@media (hover: hover) {
		.choice:not([aria-checked='true']):not(:disabled):hover {
			background: var(--sf2);
		}
	}
	.choice:focus-visible {
		outline-offset: calc(-1 * var(--ring-w-3));
	}
	.mark {
		width: var(--s-5);
		height: var(--s-5);
		margin-top: var(--s-h);
		border-radius: 50%;
		background: var(--field);
		box-shadow: inset 0 0 0 var(--ring-w-1h) var(--ctl);
		transition: box-shadow var(--dur-swap) var(--ease-out);
	}
	[aria-checked='true'] .mark {
		box-shadow: inset 0 0 0 var(--ring-w-6) var(--btn);
	}
	.words {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.name {
		font-size: var(--t-base);
		font-weight: var(--w-medium);
		line-height: var(--lh-snug);
	}
	[aria-checked='true'] .name {
		font-weight: var(--w-semi);
	}
	.hint {
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	@media (prefers-reduced-motion: reduce) {
		.mark {
			transition: none;
		}
	}
</style>
