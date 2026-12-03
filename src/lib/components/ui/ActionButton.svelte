<script lang="ts">
	// One `Action` (action.ts) drawn as a `Button`: the docked bar and the page header share it,
	// so a page describes its action once and it looks the same in both places.
	import Button from './Button.svelte';
	import type { Action } from './action.js';

	let {
		action,
		variant = 'primary',
		size = 'md',
		hold = false
	}: {
		action: Action;
		variant?: 'primary' | 'secondary' | 'quiet' | 'danger';
		size?: 'sm' | 'md' | 'lg';
		/** Another action beside it is running: it waits too. */
		hold?: boolean;
	} = $props();
</script>

<Button
	{variant}
	{size}
	href={action.href}
	type={action.href ? undefined : (action.type ?? 'button')}
	form={action.form}
	icon={action.icon}
	busy={action.busy}
	busyLabel={action.busyLabel}
	disabled={action.disabled || hold || undefined}
	title={action.disabled ? action.disabledReason : undefined}
	onclick={action.onclick}
>
	{action.label}
</Button>
