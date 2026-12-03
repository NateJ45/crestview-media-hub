<script lang="ts">
	// Switches, "Search": the index (rebuild it), the AI switches and "Speak a search" (admins
	// only), each saying what it sends where and whether it may cost money. One settings group (DESIGN.md "Settings
	// groups and rows"): a row for the index, then a row per AI switch.
	import { enhance } from '$app/forms';
	import { AI_WORDS, type AiState } from '#lib/search/ai-words.js';
	import { VOICE_WORDS } from '#lib/search/voice.js';
	import Button from '../ui/Button.svelte';
	import SettingsGroup from '../ui/SettingsGroup.svelte';
	import SettingRow from '../ui/SettingRow.svelte';
	import AiMark from './AiMark.svelte';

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
</script>

<SettingsGroup
	id="search"
	title="Search"
	sem="searches"
	help={canSwitch
		? 'The index runs by itself. Each switch below sends words or sound to an outside service.'
		: 'The index runs by itself. Only an admin can change the switches below.'}
>
	{#snippet action()}
		<a class="link" href="/admin/search">Misses and words</a>
	{/snippet}
	<SettingRow
		label="The search index"
		hint="{units} things indexed{built
			? `, last updated ${built}`
			: ''}. It keeps itself up to date."
	>
		{#if canReindex}
			<form method="post" action="?/reindex" use:enhance>
				<Button type="submit" size="sm" variant="secondary" icon="search">
					Reindex everything
				</Button>
			</form>
		{/if}
	</SettingRow>
	{#if message}<p class="msg" role="status"><strong>{message}</strong></p>{/if}
	{#each ai as s (s.feature)}
		<SettingRow
			label={AI_WORDS[s.feature].title}
			hint={s.ready
				? AI_WORDS[s.feature].says
				: `${AI_WORDS[s.feature].says} Needs ${AI_WORDS[s.feature].needs} first, which is not set up.`}
		>
			<div class="ctl">
				<AiMark state={s.on ? 'on' : s.wanted ? 'waiting' : 'off'} />
				{#if canSwitch}
					<form method="post" action="?/ai" use:enhance>
						<input type="hidden" name="feature" value={s.feature} />
						<input type="hidden" name="on" value={s.wanted ? '0' : '1'} />
						<Button type="submit" size="sm" variant={s.wanted ? 'quiet' : 'secondary'}>
							{s.wanted ? 'Switch off' : 'Switch on'}
						</Button>
					</form>
				{/if}
			</div>
		</SettingRow>
	{/each}
	<SettingRow label={VOICE_WORDS.title} hint="{VOICE_WORDS.says} Needs {VOICE_WORDS.needs}.">
		<div class="ctl">
			<AiMark state={voice ? 'on' : 'off'} />
			{#if canSwitch}
				<form method="post" action="?/voice" use:enhance>
					<input type="hidden" name="on" value={voice ? '0' : '1'} />
					<Button type="submit" size="sm" variant={voice ? 'quiet' : 'secondary'}>
						{voice ? 'Switch off' : 'Switch on'}
					</Button>
				</form>
			{/if}
		</div>
	</SettingRow>
</SettingsGroup>

<style>
	.link {
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h);
		color: var(--acc);
		font-weight: var(--w-semi);
		font-size: var(--t-sm);
	}
	.ctl {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: end;
		gap: var(--s-3);
	}
	form {
		margin: 0;
	}
	.msg {
		margin: 0;
		padding: var(--s-3) var(--card-pad);
		font-size: var(--t-sm);
	}
</style>
