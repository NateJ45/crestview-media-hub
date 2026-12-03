<script lang="ts">
	// Setup, "Search": rebuild the index, the AI switches and "Speak a search" (admins only),
	// each saying what it sends where and whether it may cost money.
	import { enhance } from '$app/forms';
	import { AI_WORDS, type AiState } from '#lib/search/ai-words.js';
	import { VOICE_WORDS } from '#lib/search/voice.js';
	import Button from '../ui/Button.svelte';
	import Card from '../ui/Card.svelte';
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

<Card class="s-12 m-12" title="Search" sem="searches" level={3}>
	<div id="search" class="top">
		<p>
			{units} things indexed{built ? `, last updated ${built}` : ''}. It keeps itself up to date.
		</p>
		{#if canReindex}
			<form method="post" action="?/reindex" use:enhance>
				<Button type="submit" size="sm" variant="secondary" icon="search">
					Reindex everything
				</Button>
			</form>
			<a class="link" href="/admin/search">Misses and words</a>
		{/if}
	</div>
	{#if message}<p role="status"><strong>{message}</strong></p>{/if}
	<ul class="ai">
		{#each ai as s (s.feature)}
			<li>
				<div class="head">
					<h4>{AI_WORDS[s.feature].title}</h4>
					<AiMark state={s.on ? 'on' : s.wanted ? 'waiting' : 'off'} />
				</div>
				<p>{AI_WORDS[s.feature].says}</p>
				{#if !s.ready}
					<p class="small">Needs {AI_WORDS[s.feature].needs} first, which is not set up.</p>
				{/if}
				{#if canSwitch}
					<form method="post" action="?/ai" use:enhance>
						<input type="hidden" name="feature" value={s.feature} />
						<input type="hidden" name="on" value={s.wanted ? '0' : '1'} />
						<Button type="submit" size="sm" variant={s.wanted ? 'quiet' : 'secondary'}>
							{s.wanted ? 'Switch off' : 'Switch on'}
						</Button>
					</form>
				{/if}
			</li>
		{/each}
		<li>
			<div class="head">
				<h4>{VOICE_WORDS.title}</h4>
				<AiMark state={voice ? 'on' : 'off'} />
			</div>
			<p>{VOICE_WORDS.says}</p>
			<p class="small">Needs {VOICE_WORDS.needs}.</p>
			{#if canSwitch}
				<form method="post" action="?/voice" use:enhance>
					<input type="hidden" name="on" value={voice ? '0' : '1'} />
					<Button type="submit" size="sm" variant={voice ? 'quiet' : 'secondary'}>
						{voice ? 'Switch off' : 'Switch on'}
					</Button>
				</form>
			{/if}
		</li>
	</ul>
	{#if !canSwitch}<p class="small">Only an admin can switch these.</p>{/if}
</Card>

<style>
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.top p {
		margin: 0;
		flex: 1;
		min-width: 14rem;
	}
	.link {
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h);
		color: var(--acc);
		font-weight: 700;
	}
	.ai {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
		gap: var(--s-3);
		margin: var(--s-4) 0 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		padding: var(--s-4);
		border-radius: var(--r-md);
		background: var(--sf2);
	}
	li form {
		margin-top: auto;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--s-2);
	}
	h4,
	li p {
		margin: 0;
	}
	h4 {
		font-size: var(--t-md);
	}
	.small {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
