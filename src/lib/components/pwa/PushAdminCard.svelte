<script lang="ts">
	// Notifications to phones on /admin/switches: the one switch (off, test on my devices, on for
	// everyone) and "Send me a test", as one settings group (DESIGN.md "Settings groups and rows"):
	// a row per choice, the chosen one marked, the others with Choose. Admins change it;
	// coordinators see how it stands.
	import Icon from '../Icon.svelte';
	import Button from '../ui/Button.svelte';
	import RowsCard from '../ui/RowsCard.svelte';
	import SettingRow from '../ui/SettingRow.svelte';
	import ConfirmSheet from '../ui/ConfirmSheet.svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { NOT_ON_WORDS, type PushMode } from '#lib/push-rules.js';
	import { pushConfirm } from '#lib/switch-words.js';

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

<div id="push-card">
	<RowsCard
		title="Notifications to phones"
		sem="phone-push"
		figure={word}
		figureTone={word === 'On' ? 'ok' : 'default'}
		{help}
	>
		{#if !push.keys}
			<SettingRow
				label="Not set up yet"
				hint="The keys are not set on the server. The steps are in the switch checklist."
				inline
			>
				{#if stepsHref}<a class="steps" href={stepsHref}>See the steps</a>{/if}
			</SettingRow>
		{:else if push.canManage}
			{#each CHOICES as c (c.mode)}
				<SettingRow label={c.label} hint={c.how}>
					{#if push.mode === c.mode}
						<span class="chosen"><Icon name="check" size={16} stroke={3} />Chosen</span>
					{:else}
						<Button
							type="button"
							size="sm"
							variant="secondary"
							disabled={saving}
							aria-label="Choose: {c.label}"
							onclick={() => {
								pending = c.mode;
								asking = true;
							}}
						>
							Choose
						</Button>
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
			<SettingRow label="Who changes it" hint="An admin turns this on or off.">{''}</SettingRow>
		{/if}
	</RowsCard>
</div>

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
	.chosen {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--btn-h-sm, var(--btn-h));
		font-weight: var(--w-semi);
		color: var(--acc);
	}
	.steps {
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h-sm);
		color: var(--acc);
		font-weight: var(--w-semi);
		font-size: var(--t-sm);
		white-space: nowrap;
	}
	form {
		margin: 0;
	}
</style>
