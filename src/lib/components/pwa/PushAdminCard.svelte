<script lang="ts">
	// Notifications to phones on /admin/switches: the one switch (off, test on my devices, on for
	// everyone) and "Send me a test", as one settings group (DESIGN.md "Settings groups and rows"):
	// a row per choice, the chosen one marked, the others with Choose. Admins change it;
	// coordinators see how it stands.
	import Icon from '../Icon.svelte';
	import { Button } from '../ui/index.js';
	import SettingsGroup from '../ui/SettingsGroup.svelte';
	import SettingRow from '../ui/SettingRow.svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { NOT_ON_WORDS, type PushMode } from '#lib/push-rules.js';

	let {
		push
	}: {
		push: { keys: boolean; mode: PushMode; updatedBy: string; mine: boolean; canManage: boolean };
	} = $props();

	let saving = $state(false);
	const CHOICES: { mode: PushMode; label: string; how: string }[] = [
		{ mode: 'off', label: 'Off', how: 'Nothing is sent and nothing can subscribe.' },
		{ mode: 'test', label: 'Test on my devices', how: 'Only your own devices get anything.' },
		{ mode: 'on', label: 'On for everyone', how: 'People turn it on per phone in Settings.' }
	];
	const live = $derived(push.keys && push.mode !== 'off');
	const word = $derived(
		!push.keys || push.mode === 'off' ? 'Off' : push.mode === 'test' ? 'Testing' : 'On'
	);
	const help = $derived(
		!live
			? NOT_ON_WORDS
			: push.mode === 'test'
				? `Test mode: only ${push.mine ? 'your' : `${push.updatedBy}'s`} devices can be sent anything.`
				: 'People get a buzz only for things that need them, quiet from 9pm to 8am.'
	);
</script>

<SettingsGroup
	id="push-card"
	title="Notifications to phones"
	sem="phone-push"
	state={word}
	tone={word === 'On' ? 'ok' : word === 'Testing' ? 'warn' : 'neutral'}
	{help}
>
	{#if !push.keys}
		<SettingRow
			label="Not set up yet"
			hint="The keys are not set on the server. The steps are in the switch checklist."
		>
			<span class="quiet">Off</span>
		</SettingRow>
	{:else if push.canManage}
		{#each CHOICES as c (c.mode)}
			<SettingRow label={c.label} hint={c.how}>
				{#if push.mode === c.mode}
					<span class="chosen"><Icon name="check" size={16} stroke={3} />Chosen</span>
				{:else}
					<form
						method="POST"
						action="?/pushMode"
						use:busyEnhance={{ busy: (b) => (saving = b), toast: true }}
					>
						<Button
							type="submit"
							name="mode"
							value={c.mode}
							size="sm"
							variant="secondary"
							disabled={saving}
							aria-label="Choose: {c.label}"
						>
							Choose
						</Button>
					</form>
				{/if}
			</SettingRow>
		{/each}
		{#if live}
			<SettingRow label="Send me a test" hint="A notice to your own devices, to see it arrive.">
				<form method="POST" action="?/pushTest" use:busyEnhance={{ toast: true }}>
					<Button type="submit" size="sm" variant="secondary" icon="bell">Send me a test</Button>
				</form>
			</SettingRow>
		{/if}
	{:else}
		<SettingRow label="Who changes it" hint="An admin turns this on or off.">
			<span class="quiet">{word}</span>
		</SettingRow>
	{/if}
</SettingsGroup>

<style>
	.chosen {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--btn-h-sm, var(--btn-h));
		font-weight: 600;
		color: var(--acc);
	}
	.quiet {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	form {
		margin: 0;
	}
</style>
