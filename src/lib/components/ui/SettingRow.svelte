<script lang="ts">
	// One setting inside a `SettingsGroup` (DESIGN.md "Settings groups and rows"): the name and a
	// one-line hint on the left, the control on the right (a switch, a segmented control, a
	// button), with its state in a word beside it. Narrow, or with `stack`, the control drops
	// under the words and takes the full width (a table, a form, a list). Rows are divided by a
	// hairline the group draws (`SettingsGroup`).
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
		reach = false,
		state,
		stateTone = 'off',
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
		/** One grey sentence under the hint: what changing this does to other people. */
		consequence?: string;
		/** A small worded chip beside the name ("Sends to phones"). */
		tag?: string;
		/** The tag says this setting reaches beyond the hub (phones, email, an outside service, the
		 * Sheet): it is drawn outlined with an arrow, so far-reaching rows stand apart. */
		reach?: boolean;
		/** Where it stands, in a word or two, for a row whose control is not a switch ("Off",
		 * "Not set up", "On for test only"): a small mark and the word, before the control. */
		state?: string;
		/** `on` a filled accent dot, `off` a hollow one, `wait` an amber one. Never red or green. */
		stateTone?: 'on' | 'off' | 'wait';
		children?: Snippet;
	} = $props();

	const group = getContext<{ isDimmed: () => boolean; place: () => number } | undefined>(
		'settings-group'
	);
	const place = group ? group.place() : 0;
	const dimmed = $derived(!!group && place > 0 && group.isDimmed());
</script>

{#if href}
	<a class="row link press" class:dimmed {href} inert={dimmed || undefined}>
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
				{#if tag}
					<span class="tag" class:reach>
						{#if reach}<Icon name="external" size={12} stroke={2.2} />{/if}{tag}
					</span>
				{/if}
			</div>
			{#if hint}<p class="hint">{hint}</p>{/if}
			{#if consequence}<p class="consequence">{consequence}</p>{/if}
		</div>
		<div class="control">
			<div class="ctl">
				{#if state}
					<span class="state {stateTone}">
						<span class="mark" aria-hidden="true"></span>{state}
					</span>
				{/if}
				{@render children?.()}
				<span class="saved" aria-live="polite">
					{#if saved}<Icon name="check" size={14} stroke={2.6} />Saved{/if}
				</span>
			</div>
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
		gap: var(--s-1);
		min-width: 0;
	}
	.name {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-regular);
		line-height: var(--lh-snug);
		color: var(--ink);
	}
	.hint {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
		line-height: var(--lh-body);
		color: var(--ink2);
		max-width: 62ch;
		text-wrap: pretty;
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
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-medium);
		line-height: var(--lh-body);
		white-space: nowrap;
	}
	/* Reaches beyond the hub: outlined, with the arrow, in the "needs a look" hue and its word. */
	.tag.reach {
		background: var(--warnbg);
		color: var(--warn);
		font-weight: var(--w-semi);
	}
	.ctl {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-3);
	}
	/* A field in a stacked row fills the row, as its words above it do. */
	.stack .ctl > :global(.field) {
		flex: 1 1 100%;
		min-width: 0;
	}
	.state {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		color: var(--ink2);
		white-space: nowrap;
	}
	.mark {
		width: var(--s-2);
		height: var(--s-2);
		border-radius: 50%;
		box-shadow: inset 0 0 0 var(--ring-w-1h) var(--ctl);
	}
	.state.on {
		color: var(--ink);
	}
	.state.on .mark {
		background: var(--btn);
		box-shadow: none;
	}
	.state.wait .mark {
		background: var(--warn);
		box-shadow: none;
	}
	.saved {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		color: var(--ink2);
	}
	.saved:empty {
		display: none;
	}
	.consequence {
		margin: 0;
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		color: var(--ink3);
		max-width: 62ch;
		text-wrap: pretty;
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
	.link:focus-visible {
		outline-offset: calc(-1 * var(--ring-w-3));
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
			gap: var(--s-8);
		}
		.row:not(.stack) .control {
			justify-self: end;
		}
		.row:not(.stack) .ctl {
			justify-content: end;
			flex-wrap: nowrap;
		}
	}
</style>
