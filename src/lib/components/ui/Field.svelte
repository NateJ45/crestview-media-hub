<script lang="ts">
	// A labelled form field: label above, hint under the label, error under the control. One
	// component for every input, so a route never needs a raw <input>:
	//   text, email, number, date, tel, url, password: <Field label id bind:value type="email" />
	//   select:   <Field type="select" options={[{ value: 'a', label: 'A' }]} bind:value />
	//   textarea: <Field type="textarea" rows={5} bind:value />
	//   limit:    <Field max={400} ... /> (or maxlength) shows a calm "142 of 400" counter under the
	//     control; it warns (never red) from 90% and only reads aloud from there. A search box
	//     never shows one: its maxlength is a guard, not a writing limit.
	//   checkbox: <Field type="checkbox" bind:checked label="Send me a reminder" />
	//     posts "on" when ticked, or its own `value` when you give one (needed for several
	//     boxes sharing a name). It is a whole-row target: label, then the hint under it.
	//   optional: <Field optional ... /> adds a quiet "Optional" after the label text.
	// Placeholders only show a real example (email, url, search, or a caller's own); a plain
	// text field or textarea has none, so an empty field is white, not greyed out.
	// With children, pass your own control and spread the attributes it is given:
	//   <Field label="Notes" id="n">{#snippet children(a)}<textarea class="input" {...a}></textarea>{/snippet}</Field>
	import type { Snippet } from 'svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';
	import Icon from '../Icon.svelte';
	import { counterFor } from './field-count.js';
	import { rise } from '#lib/motion.js';

	type IconName = import('svelte').ComponentProps<typeof Icon>['name'];

	type ControlAttrs = {
		id: string;
		'aria-describedby': string | undefined;
		'aria-invalid': 'true' | undefined;
	};

	let {
		label,
		id,
		hint,
		error,
		type,
		value = $bindable(''),
		checked = $bindable(false),
		options,
		rows,
		max,
		icon,
		hideLabel = false,
		optional = false,
		children,
		...rest
	}: {
		label: string;
		id: string;
		hint?: string;
		error?: string | null;
		/** An input type, or `select`, `textarea`. Default: text. */
		type?: HTMLInputAttributes['type'] | 'select' | 'textarea';
		value?: string;
		/** For `type="checkbox"`. */
		checked?: boolean;
		/** For `type="select"`. */
		options?: { value: string; label: string; group?: string }[];
		/** For `type="textarea"`. Default: sized from the limit, else 3; it grows with its text. */
		rows?: number;
		/** A character limit to count against (text, email, url, tel, search, password and
		 *  textarea; `maxlength` is used when this is not given). On a number field it is the
		 *  usual numeric `max` and nothing is counted. */
		max?: number | string;
		/** A leading icon inside a text input, e.g. "search". Decorative: the label names it. */
		icon?: IconName;
		/** Keep the label for screen readers only (a search box in a toolbar). */
		hideLabel?: boolean;
		/** Say "Optional" after the label text. */
		optional?: boolean;
		children?: Snippet<[ControlAttrs]>;
	} & Omit<HTMLInputAttributes, 'value' | 'checked' | 'children' | 'type'> = $props();

	const countable = $derived(
		type === undefined ||
			type === 'textarea' ||
			['text', 'email', 'url', 'tel', 'password'].includes(type as string)
	);
	const limit = $derived.by(() => {
		// A custom control (children) is counted only when the caller passes its value too.
		if (!countable || (children && value === undefined)) return 0;
		const n = Number(max ?? (rest as { maxlength?: number | string }).maxlength);
		return Number.isFinite(n) && n > 0 ? n : 0;
	});
	const used = $derived(String(value ?? '').length);
	const count = $derived(counterFor(used, limit));
	const sizedRows = $derived(rows ?? (limit ? Math.min(8, Math.max(2, Math.ceil(limit / 80))) : 3));

	const attrs = $derived<ControlAttrs>({
		id,
		'aria-describedby':
			[hint ? `${id}-hint` : '', error ? `${id}-err` : '', limit ? `${id}-count` : '']
				.filter(Boolean)
				.join(' ') || undefined,
		'aria-invalid': error ? 'true' : undefined
	});
	const inputRest = $derived({
		...rest,
		...(type ? { type } : {}),
		...(!countable && max !== undefined ? { max } : {})
	} as HTMLInputAttributes);
	// A placeholder shows only a real example: a caller's own wins, then email, url and search. Plain
	// text, textarea and tel get none (the field is white, so empty does not read as off). A find
	// field gets a leading search icon.
	const ph = $derived.by(() => {
		if (rest.placeholder !== undefined) return rest.placeholder;
		if (type === 'email') return 'name@example.com';
		if (type === 'url') return 'https://';
		if (type === 'search') return /^find /i.test(label) ? `Type ${label.slice(5)}` : 'Search';
		return undefined;
	});
	const leadIcon = $derived(icon ?? (type === 'search' ? 'search' : undefined));
	const ownValue = $derived(value ? { value } : {});
</script>

{#if type === 'checkbox'}
	<div class="field">
		<div class="check-row">
			<!-- No value given: leave the attribute off, so the box posts "on". -->
			<input type="checkbox" class="box" bind:checked {...attrs} {...rest} {...ownValue} />
			<label class="label check-label" for={id}>{label}</label>
			{#if hint}<p class="hint hint-check" id="{id}-hint">{hint}</p>{/if}
		</div>
		{#if error}<p class="err" id="{id}-err" in:rise={{ duration: 160, y: 4 }}>{error}</p>{/if}
	</div>
{:else}
	<div class="field">
		<label class="label" class:sr={hideLabel} for={id}>
			{label}{#if optional}<span class="opt">Optional</span>{/if}
		</label>
		{#if hint}<p class="hint" id="{id}-hint">{hint}</p>{/if}
		{#if children}
			{@render children(attrs)}
		{:else if type === 'select'}
			<select class="input select" bind:value {...attrs} {...rest as object}>
				{#each (options ?? []).filter((o) => !o.group) as o (o.value)}
					<option value={o.value}>{o.label}</option>
				{/each}
				{#each [...new Set((options ?? [])
							.map((o) => o.group)
							.filter((g): g is string => !!g))] as g (g)}
					<optgroup label={g}>
						{#each (options ?? []).filter((o) => o.group === g) as o (o.value)}
							<option value={o.value}>{o.label}</option>
						{/each}
					</optgroup>
				{/each}
			</select>
		{:else if type === 'textarea'}
			<textarea
				class="input"
				rows={sizedRows}
				style:--rows={sizedRows}
				bind:value
				{...attrs}
				{...rest as object}
				placeholder={ph}></textarea>
		{:else if leadIcon}
			<span class="lead">
				<span class="lead-icon" aria-hidden="true"><Icon name={leadIcon} size={18} /></span>
				<input class="input" bind:value {...attrs} {...inputRest} placeholder={ph} />
			</span>
		{:else}
			<input
				class="input"
				class:short={limit > 0 && limit <= 60}
				style:--ml={limit}
				bind:value
				{...attrs}
				{...inputRest}
				placeholder={ph}
			/>
		{/if}
		{#if limit}
			<p
				class="count"
				class:short={type !== 'textarea' && type !== 'select' && !leadIcon && limit <= 60}
				style:--ml={limit}
				class:near={count.level === 'near' || count.level === 'full'}
				class:over={count.level === 'over'}
				id="{id}-count"
				aria-live={count.level === 'ok' ? 'off' : 'polite'}
			>
				<span>{count.text}</span>
			</p>
		{/if}
		{#if error}<p class="err" id="{id}-err" in:rise={{ duration: 160, y: 4 }}>{error}</p>{/if}
	</div>
{/if}

<style>
	.field {
		display: flex;
		flex-direction: column;
		gap: var(--s-1h);
		min-width: 0;
	}
	.label.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.label {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		color: var(--ink);
	}
	.hint {
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
		color: var(--ink3);
		margin-top: calc(var(--s-h) * -1);
		margin-bottom: var(--s-h);
	}
	.opt {
		margin-left: var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		color: var(--ink3);
	}
	.count {
		margin: 0;
		align-self: flex-end;
		font-size: var(--t-xs);
		color: var(--ink2);
		font-variant-numeric: tabular-nums;
	}
	/* Under a short input the counter ends at the input's right edge, not the column's. */
	.count.short {
		/* ch is measured in the input's own size; the words inside stay small. */
		font-size: var(--t-base);
		align-self: stretch;
		text-align: right;
		max-width: min(100%, calc(var(--ml) * 1ch + 8ch));
	}
	.count > span {
		font-size: var(--t-xs);
	}
	.count.near {
		color: var(--warn);
		font-weight: var(--w-semi);
	}
	.count.over {
		color: var(--bad);
		font-weight: var(--w-semi);
	}
	.input.short {
		max-width: min(100%, calc(var(--ml) * 1ch + 8ch));
	}
	.err {
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		line-height: var(--lh-snug);
		color: var(--bad);
	}
	/* A check row: box in column 1, label then hint in column 2. The label's ::after covers the
	   row, so a click anywhere on it ticks the box. */
	.check-row {
		position: relative;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		column-gap: var(--s-3);
		align-items: start;
		padding: var(--s-2) var(--s-3);
		margin-inline: calc(-1 * var(--s-3));
		border-radius: var(--r-sm);
		min-height: max(var(--btn-h), var(--tap, 44px));
		transition: background-color var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.check-row:hover {
			background: var(--sf2);
		}
	}
	.check-row:has(.box:focus-visible) {
		outline: 3px solid var(--acc);
		outline-offset: 0;
	}
	.check-label {
		grid-column: 2;
		cursor: pointer;
		font-size: var(--t-base);
		font-weight: var(--w-medium);
	}
	.check-label::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	.box {
		grid-column: 1;
		grid-row: 1;
		/* 24px: WCAG 2.2 target size (2.5.8), in Standard and Large text (the box is in rem, so it only grows) */
		width: 1.5rem;
		height: 1.5rem;
		/* centre the box on the label's first line */
		margin: calc((1.4em - 1.5rem) / 2) 0 0; /* raw-ok: centres the 1.5rem box on the first line */
		padding: 0;
		accent-color: var(--acc);
		cursor: pointer;
	}
	.box:focus-visible {
		outline: none;
	}
	.hint-check {
		grid-column: 2;
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.lead {
		position: relative;
		display: block;
	}
	.lead-icon {
		position: absolute;
		left: var(--s-3);
		top: 50%;
		transform: translateY(-50%);
		display: inline-flex;
		color: var(--ink3);
		pointer-events: none;
	}
	.lead .input {
		width: 100%;
		padding-left: var(--s-10);
	}
</style>
