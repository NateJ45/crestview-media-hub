<script lang="ts">
	// A labelled form field: label above, hint under the label, error under the control. One
	// component for every input, so a route never needs a raw <input>:
	//   text, email, number, date, tel, url, password: <Field label id bind:value type="email" />
	//   select:   <Field type="select" options={[{ value: 'a', label: 'A' }]} bind:value />
	//   textarea: <Field type="textarea" rows={5} bind:value />
	//   checkbox: <Field type="checkbox" bind:checked label="Send me a reminder" />
	//     posts "on" when ticked, or its own `value` when you give one (needed for several
	//     boxes sharing a name).
	// With children, pass your own control and spread the attributes it is given:
	//   <Field label="Notes" id="n">{#snippet children(a)}<textarea class="input" {...a}></textarea>{/snippet}</Field>
	import type { Snippet } from 'svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';
	import Icon from '../Icon.svelte';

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
		rows = 4,
		icon,
		hideLabel = false,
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
		options?: { value: string; label: string }[];
		/** For `type="textarea"`. */
		rows?: number;
		/** A leading icon inside a text input, e.g. "search". Decorative: the label names it. */
		icon?: IconName;
		/** Keep the label for screen readers only (a search box in a toolbar). */
		hideLabel?: boolean;
		children?: Snippet<[ControlAttrs]>;
	} & Omit<HTMLInputAttributes, 'value' | 'checked' | 'children' | 'type'> = $props();

	const attrs = $derived<ControlAttrs>({
		id,
		'aria-describedby':
			[hint ? `${id}-hint` : '', error ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined,
		'aria-invalid': error ? 'true' : undefined
	});
	const inputRest = $derived({ ...rest, ...(type ? { type } : {}) } as HTMLInputAttributes);
	// An empty field must not read as switched off: every text field carries a placeholder (a caller's
	// own wins) and a find field a leading search icon.
	const ph = $derived.by(() => {
		if (rest.placeholder !== undefined) return rest.placeholder;
		if (type === undefined || type === 'text' || type === 'textarea') return 'Type here';
		if (type === 'email') return 'you@example.com';
		if (type === 'tel') return 'Phone number';
		if (type === 'url') return 'https://';
		if (type === 'search') return /^find /i.test(label) ? `Type ${label.slice(5)}` : 'Search';
		return undefined;
	});
	const leadIcon = $derived(icon ?? (type === 'search' ? 'search' : undefined));
	const ownValue = $derived(value ? { value } : {});
</script>

{#if type === 'checkbox'}
	<div class="field">
		<label class="check" for={id}>
			<!-- No value given: leave the attribute off, so the box posts "on". -->
			<input type="checkbox" class="box" bind:checked {...attrs} {...rest} {...ownValue} />
			<span class="label">{label}</span>
		</label>
		{#if hint}<p class="hint hint-check" id="{id}-hint">{hint}</p>{/if}
		{#if error}<p class="err" id="{id}-err">{error}</p>{/if}
	</div>
{:else}
	<div class="field">
		<label class="label" class:sr={hideLabel} for={id}>{label}</label>
		{#if hint}<p class="hint" id="{id}-hint">{hint}</p>{/if}
		{#if children}
			{@render children(attrs)}
		{:else if type === 'select'}
			<select class="input select" bind:value {...attrs} {...rest as object}>
				{#each options ?? [] as o (o.value)}
					<option value={o.value}>{o.label}</option>
				{/each}
			</select>
		{:else if type === 'textarea'}
			<textarea class="input" {rows} bind:value {...attrs} {...rest as object} placeholder={ph}
			></textarea>
		{:else if leadIcon}
			<span class="lead">
				<span class="lead-icon" aria-hidden="true"><Icon name={leadIcon} size={18} /></span>
				<input class="input" bind:value {...attrs} {...inputRest} placeholder={ph} />
			</span>
		{:else}
			<input class="input" bind:value {...attrs} {...inputRest} placeholder={ph} />
		{/if}
		{#if error}<p class="err" id="{id}-err">{error}</p>{/if}
	</div>
{/if}

<style>
	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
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
		font-size: var(--t-base);
		font-weight: 650;
		color: var(--ink);
	}
	.hint {
		font-size: var(--t-sm);
		color: var(--ink3);
		margin-top: -2px;
	}
	.hint-check {
		margin: 0 0 0 calc(1.25rem + var(--s-2));
	}
	.err {
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--bad);
	}
	.check {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		cursor: pointer;
	}
	.check .label {
		font-weight: 600;
	}
	.box {
		flex-shrink: 0;
		width: 1.25rem;
		height: 1.25rem;
		margin: 0;
		padding: 0;
		accent-color: var(--acc);
		cursor: pointer;
	}
	.box:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -2px;
		border-radius: var(--r-sm);
	}
	.lead {
		position: relative;
		display: block;
	}
	.lead-icon {
		position: absolute;
		left: 12px;
		top: 50%;
		transform: translateY(-50%);
		display: inline-flex;
		color: var(--ink3);
		pointer-events: none;
	}
	.lead .input {
		width: 100%;
		padding-left: 40px;
	}
	.select {
		appearance: auto;
		padding-right: var(--s-3);
	}
</style>
