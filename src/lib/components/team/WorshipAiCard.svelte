<script lang="ts">
	// /admin/worship, admins only (worship.ai): the switch for the AI reader for worship orders
	// (server/worship-ai.ts). It says what is sent where before it is switched on. Its own
	// switch: nothing to do with the search AI switches on Setup.
	import { enhance } from '$app/forms';
	import AiMark from '../search/AiMark.svelte';
	import Button from '../ui/Button.svelte';
	import Card from '../ui/Card.svelte';
	import Hidden from '../ui/Hidden.svelte';
	import type { WorshipAiState } from '#lib/server/worship-ai.js';

	let { ai }: { ai: WorshipAiState } = $props();
</script>

<Card class="ai-card" title="AI reader" sem="read-by-ai" level={2} pad="lg">
	<div class="head">
		<AiMark state={ai.on ? 'on' : ai.wanted ? 'waiting' : 'off'} />
		{#if ai.wanted}
			<span class="small">{ai.calls} of {ai.perDay} reads used today, {ai.kept} kept</span>
		{/if}
	</div>
	<p>
		The usual reader always goes first. When it cannot pick the items out of an order of worship,
		this sends that document's words to a Cloudflare Workers AI model, inside the hub's own
		Cloudflare account, and asks it to name the items. Only items written in the document are kept,
		and the order page marks them "Read by AI, check it". It runs when a file comes in and on Read
		again, never when someone opens a page.
	</p>
	{#if !ai.ready}
		<p class="small">It needs the Workers AI binding first, which is not set up.</p>
	{/if}
	<form method="POST" action="?/ai" use:enhance>
		<Hidden fields={{ on: ai.wanted ? '0' : '1' }} />
		<Button type="submit" size="sm" variant={ai.wanted ? 'quiet' : 'secondary'}>
			{ai.wanted ? 'Switch off' : 'Switch on'}
		</Button>
	</form>
</Card>

<style>
	:global(.ai-card) {
		margin-top: var(--s-4);
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.small {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	p {
		margin: var(--s-3) 0;
		max-width: 70ch;
	}
</style>
