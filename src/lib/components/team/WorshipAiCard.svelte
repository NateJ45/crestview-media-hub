<script lang="ts">
	// Switches, admins only (worship.ai; it was on /admin/worship before step 11): the switch for the AI reader for worship orders
	// (server/worship-ai.ts). It says what is sent where before it is switched on. Its own
	// switch: nothing to do with the search AI switches on Setup. Built as the sibling of the
	// Planning Center card (DESIGN.md "Planning Center card"): the state in a word, three plain
	// facts, then what it needs as rows (the binding, the switch).
	import { enhance } from '$app/forms';
	import Icon from '../Icon.svelte';
	import AiMark from '../search/AiMark.svelte';
	import Card from '../ui/Card.svelte';
	import StatusChip from '../ui/StatusChip.svelte';
	import Switch from '../ui/Switch.svelte';
	import type { WorshipAiState } from '#lib/server/worship-ai.js';

	let { ai, action = '?/ai' }: { ai: WorshipAiState; action?: string } = $props();

	const facts = [
		{
			icon: 'list',
			text: 'The usual reader always goes first. This only helps when it cannot pick the items out of an order of worship.'
		},
		{
			icon: 'layers',
			text: 'It sends that document’s words to a Cloudflare Workers AI model, inside the hub’s own Cloudflare account. Only items written in the document are kept.'
		},
		{
			icon: 'clock',
			text: 'It runs when a file comes in and on Read again, never when someone opens a page. The order page marks the result "Read by AI, check it".'
		}
	] as const;
</script>

<Card class="ai-card" title="AI reader" level={2} pad="lg">
	<div class="lead">
		<AiMark state={ai.on ? 'on' : ai.wanted ? 'waiting' : 'off'} />
		{#if ai.wanted}
			<span class="quiet">{ai.calls} of {ai.perDay} reads used today, {ai.kept} kept</span>
		{/if}
	</div>

	<ul class="facts">
		{#each facts as f (f.icon)}
			<li>
				<span class="glyph" aria-hidden="true"><Icon name={f.icon} size={16} /></span>
				<span>{f.text}</span>
			</li>
		{/each}
	</ul>

	<ol class="steps" aria-label="What it needs">
		<li>
			<StatusChip
				state={ai.ready ? 'state-done' : 'state-waiting'}
				label={ai.ready ? 'Set' : 'Not yet'}
			/>
			<div class="what">
				<span class="name">The Workers AI binding</span>
				<span class="quiet">
					{ai.ready
						? 'In place. No key is used and nothing leaves Cloudflare.'
						: 'Not set up, so nothing can be sent yet.'}
				</span>
			</div>
		</li>
		<li>
			<form method="POST" {action} use:enhance class="switch">
				<Switch checked={ai.wanted} label="Use the AI reader" onValue="1" offValue="0" />
			</form>
			<div class="what">
				<span class="name">Switched on</span>
				<span class="quiet">
					{ai.wanted
						? 'Switching off stops it at once. Orders already read keep their mark.'
						: 'Nothing is sent to a model until this is on.'}
				</span>
			</div>
		</li>
	</ol>
</Card>

<style>
	:global(.ai-card) {
		margin-top: var(--s-4);
	}
	.lead {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.quiet {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.facts {
		display: grid;
		grid-template-columns: 1fr;
		gap: var(--s-3);
		margin: var(--s-4) 0;
		padding: 0;
		list-style: none;
	}
	.facts li {
		display: flex;
		gap: var(--s-2);
		align-items: flex-start;
		max-width: 46ch;
		color: var(--ink2);
	}
	.glyph {
		display: inline-flex;
		flex: none;
		margin-top: var(--s-1);
		color: var(--ink);
	}
	.steps {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
		border-top: 1px solid var(--ln);
	}
	.steps li {
		display: grid;
		grid-template-columns: 7.5rem 1fr; /* raw-ok: chip column, the same as the Planning Center card */
		gap: var(--s-3);
		align-items: center;
		min-height: var(--row-list);
		padding: var(--s-2) 0;
		border-bottom: 1px solid var(--ln);
	}
	.steps li > :global(:first-child) {
		justify-self: start;
	}
	.what {
		display: grid;
		gap: var(--s-1);
	}
	.name {
		font-weight: var(--w-semi);
	}
	.switch {
		display: contents;
	}
	@media (min-width: 1024px) {
		.facts {
			grid-template-columns: repeat(3, 1fr);
			gap: var(--s-5);
		}
	}
	@media (max-width: 479.98px) {
		.steps li {
			grid-template-columns: 1fr;
			gap: var(--s-1);
		}
		/* A switch keeps its words beside it, not under it. */
		.steps li:has(.switch) {
			grid-template-columns: auto 1fr;
			gap: var(--s-3);
		}
	}
</style>
