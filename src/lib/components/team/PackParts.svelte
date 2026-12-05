<script lang="ts">
	// The First Sunday pack's parts: one card each with an icon and its heading, two up when
	// there is room, then the "More to know" text. Used by the pack page and the editor's
	// preview. Words are plain text (never {@html}); the body is the parsed Markdown.
	import Icon from '../Icon.svelte';
	import { Card } from '../ui/index.js';
	import { BlockBody, parseWiki } from '#lib/editor/index.js';
	import { PACK_PARTS, type PackParts } from '#lib/first-sunday.js';
	import { reveal } from '#lib/motion.js';

	let { parts, body = '' }: { parts: PackParts; body?: string } = $props();
	const more = $derived(body.trim() ? parseWiki(body) : null);
</script>

<ul class="parts">
	{#each PACK_PARTS as p, i (p.id)}
		<li use:reveal={{ index: i }}>
			<Card>
				<h2>
					<span class="ic"><Icon name={p.icon} size={20} /></span>
					<span class="lab">
						<small>{i + 1} of {PACK_PARTS.length}</small>
						{p.label}
					</span>
				</h2>
				<p>{parts[p.id]}</p>
			</Card>
		</li>
	{/each}
</ul>
{#if more}
	<Card title="More to know">
		<BlockBody doc={more} interactive={false} />
	</Card>
{/if}

<style>
	.parts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));

		gap: var(--gutter);
		align-items: stretch;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	li > :global(*) {
		flex: 1;
	}
	h2 {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	/* The parts are in the order of the day, so each says where it comes. */
	.lab {
		display: grid;
		min-width: 0;
	}
	.lab small {
		color: var(--ink3);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.ic {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		flex-shrink: 0;
		border-radius: var(--r-pill);
		background: var(--accbg);
		color: var(--acc);
	}
	p {
		margin: 0;
		white-space: pre-line;
		overflow-wrap: anywhere;
	}
</style>
