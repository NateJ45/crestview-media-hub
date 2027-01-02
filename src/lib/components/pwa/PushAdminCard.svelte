<script lang="ts">
	// Notifications to phones on /admin/switches: one choice of three (off, test on my devices, on
	// for everyone) as a `ChoiceRows` radio group inside a settings group, then "Send me a test"
	// (DESIGN.md "Settings groups and rows"). Picking a choice asks first; the mark moves only
	// once the server has saved it. Admins change it; leaders see how it stands.
	import Button from '../ui/Button.svelte';
	import ChoiceRows from '../ui/ChoiceRows.svelte';
	import SettingsGroup from '../ui/SettingsGroup.svelte';
	import SettingRow from '../ui/SettingRow.svelte';
	import ConfirmSheet from '../ui/ConfirmSheet.svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { QUIET_WORDS, type PushMode } from '#lib/push-rules.js';
	import { pushConfirm, SWITCH_WORDS } from '#lib/switch-words.js';

	let {
		push,
		stepsHref
	}: {
		push: { keys: boolean; mode: PushMode; updatedBy: string; mine: boolean; canManage: boolean };
		/** Where the "Switching it on" steps are, when that card is on the page. */
		stepsHref?: string;
	} = $props();

	let saving = $state(false);
	// Choosing a mode asks first (ConfirmSheet); the one form below posts only on the confirm.
	let pending = $state<PushMode | null>(null);
	let asking = $state(false);
	let form = $state<HTMLFormElement>();
	const ask = $derived(pending ? pushConfirm(pending) : null);
	const CHOICES: { value: PushMode; label: string; hint: string }[] = [
		{ value: 'off', label: 'Off', hint: 'Nothing is sent, and nobody can turn notices on.' },
		{
			value: 'test',
			label: 'Test on my devices',
			hint: 'Only your own phone and computer get anything.'
		},
		{
			value: 'on',
			label: 'On for everyone',
			hint: 'Each person still chooses it per phone in their Settings.'
		}
	];
	const live = $derived(push.keys && push.mode !== 'off');
	const word = $derived(
		!push.keys
			? 'Not set up'
			: push.mode === 'off'
				? 'Off'
				: push.mode === 'test'
					? 'Testing'
					: 'On'
	);
	const modeWords = $derived(CHOICES.find((c) => c.value === push.mode)?.label ?? 'Off');
</script>

<SettingsGroup
	id="phones"
	title="Phone notices"
	help="A buzz on someone's phone for things that need them, like a cover ask. Quiet {QUIET_WORDS}."
	state={word}
	tone={word === 'On' ? 'info' : word === 'Not set up' ? 'warn' : 'neutral'}
>
	{#if !push.keys}
		<SettingRow
			label="Phone notices"
			tag={SWITCH_WORDS.push.tag}
			reach
			hint="This needs a one-time set-up on the server before it can be switched on."
			state="Not set up"
			stateTone="wait"
		>
			{#if stepsHref}
				<Button variant="secondary" size="sm" href={stepsHref}>See the steps</Button>
			{/if}
		</SettingRow>
	{:else if push.canManage}
		<ChoiceRows
			legend="Phone notices"
			choices={CHOICES}
			value={push.mode}
			disabled={saving}
			onpick={(v) => {
				pending = v as PushMode;
				asking = true;
			}}
		/>
		{#if live}
			<SettingRow
				label="Send me a test"
				hint="Sends one notice to your own devices, so you can see it arrive."
			>
				<form method="POST" action="?/pushTest" use:busyEnhance={{ toast: true }}>
					<Button type="submit" size="sm" variant="secondary" icon="bell">Send a test</Button>
				</form>
			</SettingRow>
			<SettingRow
				label="Send me one of each"
				hint="Every kind of notice with made-up words, to your own devices only."
			>
				<form method="POST" action="?/pushSamples" use:busyEnhance={{ toast: true }}>
					<Button type="submit" size="sm" variant="secondary" icon="bell">Send them all</Button>
				</form>
			</SettingRow>
		{/if}
	{:else}
		<SettingRow
			label="Phone notices"
			tag={SWITCH_WORDS.push.tag}
			reach
			hint="An admin chooses this. Ask one if it needs to change."
			state={modeWords}
			stateTone={live ? 'on' : 'off'}
		/>
	{/if}
</SettingsGroup>

<form
	bind:this={form}
	method="POST"
	action="?/pushMode"
	use:busyEnhance={{
		busy: (b) => (saving = b),
		toast: true,
		after: () => (asking = false)
	}}
>
	<input type="hidden" name="mode" value={pending ?? ''} />
</form>

{#if ask}
	<ConfirmSheet
		bind:open={asking}
		title={ask.title}
		body={ask.body}
		confirmLabel={ask.confirmLabel}
		busy={saving}
		onconfirm={() => form?.requestSubmit()}
	/>
{/if}

<style>
	form {
		margin: 0;
	}
</style>
