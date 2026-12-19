<script lang="ts">
	// Switches, "Search": the index (rebuild it), the AI switches and "Speak a search" (admins
	// only), each saying what it sends where and whether it may cost money. One settings group
	// (DESIGN.md "Settings groups and rows"): a row for the index, then a row per switch, each
	// a real `Switch` that saves on the press and says so in a toast with Undo.
	import { enhance, type ActionResult } from '$app/forms';
	import { busyEnhance, postAction } from '#lib/forms/enhance.js';
	import { searchToastWords } from '#lib/switch-words.js';
	import { toast } from '#lib/toast.svelte.js';
	import { AI_WORDS, type AiState } from '#lib/search/ai-words.js';
	import { VOICE_WORDS } from '#lib/search/voice.js';
	import Button from '../ui/Button.svelte';
	import SettingsGroup from '../ui/SettingsGroup.svelte';
	import SettingRow from '../ui/SettingRow.svelte';
	import Switch from '../ui/Switch.svelte';

	let {
		units,
		built,
		ai,
		voice = false,
		canReindex,
		canSwitch,
		message = null
	}: {
		units: number;
		/** When the index was last built, in words. */
		built: string;
		ai: AiState[];
		/** "Speak a search" is switched on. */
		voice?: boolean;
		canReindex: boolean;
		canSwitch: boolean;
		message?: string | null;
	} = $props();

	// A Search switch applies at once and says so in a toast with Undo: the Undo posts the
	// opposite choice to the same action (so it passes the same capability check).
	function switched(action: string, title: string, fields: Record<string, string>, on: boolean) {
		return (result: ActionResult) => {
			if (result.type === 'success') {
				toast.show({
					message: searchToastWords(title, on),
					tone: 'ok',
					duration: 10000,
					undo: () => postAction(`/admin/switches?/${action}`, { ...fields, on: on ? '0' : '1' })
				});
			} else if (result.type === 'failure') {
				const m = result.data?.message;
				toast.show({ message: typeof m === 'string' ? m : 'That did not change.', tone: 'error' });
			}
		};
	}
	let busy = $state(false);
	const onCount = $derived(ai.filter((s) => s.on).length + (voice ? 1 : 0));
</script>

<SettingsGroup
	id="search"
	title="Search"
	help={canSwitch
		? 'Search works by itself. The extras below send words to a service outside the hub, so each one is off until you switch it on.'
		: 'Search works by itself. Only an admin can change the extras below.'}
	state="{onCount} of {ai.length + 1} on"
>
	{#snippet action()}
		<a class="link" href="/admin/feedback?show=search">What people search for</a>
	{/snippet}
	{#each ai as s (s.feature)}
		<SettingRow
			label={AI_WORDS[s.feature].title}
			tag="Sends to an outside service"
			reach
			hint={AI_WORDS[s.feature].says}
			consequence={s.wanted && !s.ready
				? s.feature === 'web'
					? 'On by default, and waiting: it works once "Ask the hub" is switched on and set up.'
					: `Switched on, but not working yet: it needs ${AI_WORDS[s.feature].needs}, which is not set up.`
				: undefined}
			state={canSwitch ? undefined : s.on ? 'On' : s.wanted ? 'Not set up' : 'Off'}
			stateTone={s.on ? 'on' : s.wanted ? 'wait' : 'off'}
		>
			{#if canSwitch}
				<form
					method="post"
					action="?/ai"
					use:busyEnhance={{
						busy: (b) => (busy = b),
						update: false,
						after: switched('ai', AI_WORDS[s.feature].title, { feature: s.feature }, !s.wanted)
					}}
				>
					<input type="hidden" name="feature" value={s.feature} />
					<Switch
						checked={s.wanted}
						label={AI_WORDS[s.feature].title}
						onValue="1"
						offValue="0"
						disabled={busy}
					/>
				</form>
			{/if}
		</SettingRow>
	{/each}
	<SettingRow
		label={VOICE_WORDS.title}
		tag="Sends to an outside service"
		reach
		hint={VOICE_WORDS.short}
		state={canSwitch ? undefined : voice ? 'On' : 'Off'}
		stateTone={voice ? 'on' : 'off'}
	>
		{#if canSwitch}
			<form
				method="post"
				action="?/voice"
				use:busyEnhance={{
					busy: (b) => (busy = b),
					update: false,
					after: switched('voice', VOICE_WORDS.title, {}, !voice)
				}}
			>
				<Switch
					checked={voice}
					label={VOICE_WORDS.title}
					onValue="1"
					offValue="0"
					disabled={busy}
				/>
			</form>
		{/if}
	</SettingRow>
	<SettingRow
		label="Rebuild the search list"
		hint="{units} things can be found{built
			? `, last updated ${built}`
			: ''}. It keeps itself up to date; rebuild only if something is missing."
	>
		{#if canReindex}
			<form method="post" action="?/reindex" use:enhance>
				<Button type="submit" size="sm" variant="secondary">Rebuild</Button>
			</form>
		{/if}
	</SettingRow>
	{#if message}<p class="msg" role="status">{message}</p>{/if}
</SettingsGroup>

<style>
	.link {
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h-sm);
		color: var(--acc);
		font-weight: var(--w-medium);
		font-size: var(--t-sm);
		white-space: nowrap;
	}
	form {
		margin: 0;
	}
	.msg {
		margin: 0;
		padding: var(--s-3) var(--card-pad);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		color: var(--ink);
		background: var(--sf2);
	}
</style>
