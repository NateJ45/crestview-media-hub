<script lang="ts">
	// One setting inside a `SettingsGroup` (DESIGN.md "Settings groups and rows"): the name and a
	// one-line hint on the left, the control on the right (a switch, a segmented control, a
	// button). Narrow, or with `stack`, the control drops under the words and takes the full
	// width (a table, a form, a list). Rows are divided by a hairline the group draws (`SettingsGroup`).
	import { getContext, type Snippet } from 'svelte';
	import Icon from '../Icon.svelte';

	let {
		label,
		hint,
		id,
		stack = false,
		inline = false,
		value,
		href,
		saved = false,
		consequence,
		tag,
		children
	}: {
		label: string;
		/** One quiet line under the name: what it does or its state in words. */
		hint?: string;
		/** The control's id when the row labels a single field (`<label for>`); otherwise the
		 * row is plain text and the control names itself. */
		id?: string;
		/** Control under the words at every width. */
		stack?: boolean;
		/** Control beside the words at every width: only for a short control (a state chip, a
		 * one-word value), so a phone does not spend a line on it. */
		inline?: boolean;
		/** With `href`: the current value in words ("Dark"), drawn at the right before the chevron. */
		value?: string;
		/** Makes the row one link (at least `--row-list` tall): name left, `value` right, chevron.
		 * No control is drawn, so `children` is not needed. */
		href?: string;
		/** A small "Saved" word beside the control (`aria-live="polite"`); the caller clears it after 2s. */
		saved?: boolean;
		/** One grey sentence under the control: what changing this does. */
		consequence?: string;
		/** A small worded chip beside the name ("Sends to phones"). */
		tag?: string;
		children?: Snippet;
	} = $props();

	const group = getContext<{ isDimmed: () => boolean; place: () => number } | undefined>(
		'settings-group'
	);
	const place = group ? group.place() : 0;
	const dimmed = $derived(!!group && place > 0 && group.isDimmed());
</script>

{#if href}
	<a class="row link" class:dimmed {href} inert={dimmed || undefined}>
		<span class="words">
			<span class="name">{label}</span>
			{#if hint}<span class="hint">{hint}</span>{/if}
		</span>
		<span class="val">
			{#if value}<span class="v">{value}</span>{/if}
			<Icon name="chevron" size={18} />
		</span>
	</a>
{:else}
	<div class="row" class:stack class:inline class:dimmed inert={dimmed || undefined}>
		<div class="words">
			<div class="namerow">
				{#if id}<label class="name" for={id}>{label}</label>{:else}<p class="name">{label}</p>{/if}
				{#if tag}<span class="tag">{tag}</span>{/if}
			</div>
			{#if hint}<p class="hint">{hint}</p>{/if}
		</div>
		<div class="control">
			<div class="ctl">
				{@render children?.()}
				<span class="saved" aria-live="polite">
					{#if saved}Saved{/if}
				</span>
			</div>
			{#if consequence}<p class="consequence">{consequence}</p>{/if}
		</div>
	</div>
{/if}

<style>
	.row {
		display: grid;
		gap: var(--s-3);
		align-items: center;
		padding: var(--s-4) var(--card-pad);
		min-width: 0;
	}
	.words {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.name {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		color: var(--ink);
	}
	.hint {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
		line-height: var(--lh-body);
		color: var(--ink3);
		max-width: 56ch;
	}
	.control {
		min-width: 0;
	}
	.namerow {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-2);
	}
	.tag {
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-body);
	}
	.ctl {
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	.saved {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.saved:empty {
		display: none;
	}
	.consequence {
		margin: var(--s-1) 0 0;
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		color: var(--ink3);
		max-width: 56ch;
	}
	.row.dimmed,
	.row.dimmed .name,
	.row.dimmed .hint {
		color: var(--ink3);
	}
	.row.dimmed .control,
	.row.dimmed .val {
		opacity: 0.6;
	}
	.link {
		grid-template-columns: minmax(0, 1fr) auto;
		min-height: var(--row-list);
		color: var(--ink);
		text-decoration: none;
	}
	@media (hover: hover) {
		.link:hover {
			background: var(--sf2);
		}
	}
	.val {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		color: var(--ink3);
	}
	.v {
		color: var(--ink2);
		font-size: var(--t-base);
	}
	/* A short control stays beside the words even on a phone. */
	.row.inline {
		grid-template-columns: minmax(0, 1fr) auto;
	}
	.row.inline .control {
		justify-self: end;
	}
	/* Words left, control right once the group has room. The group is the container. */
	@container sgroup (min-width: 30rem) {
		.row:not(.stack) {
			grid-template-columns: minmax(0, 1fr) auto;
			gap: var(--s-6);
		}
		.row:not(.stack) .control {
			justify-self: end;
		}
	}
</style>
