<script lang="ts">
	// Switches, "Search": the index (rebuild it) and the AI switches (admins only), each saying
	// what it sends where and that it may cost money. One settings group (DESIGN.md "Settings
	// groups and rows"): a row for the index, then a row per AI switch.
	import { enhance } from '$app/forms';
	import { AI_WORDS, type AiState } from '#lib/search/ai-words.js';
	import Button from '../ui/Button.svelte';
	import SettingsGroup from '../ui/SettingsGroup.svelte';
	import SettingRow from '../ui/SettingRow.svelte';
	import AiMark from './AiMark.svelte';

	let {
		units,
		built,
		ai,
		canReindex,
		canSwitch,
		message = null
	}: {
		units: number;
		/** When the index was last built, in words. */
		built: string;
		ai: AiState[];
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
		? 'The index runs by itself. The three switches below each send words to an outside service.'
		: 'The index runs by itself. Only an admin can change the three switches below.'}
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
</SettingsGroup>

<style>
	.link {
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h);
		color: var(--acc);
		font-weight: 600;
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
