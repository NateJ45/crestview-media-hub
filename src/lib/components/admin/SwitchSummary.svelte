<script module lang="ts">
	export type Look = 'on' | 'off' | 'waiting';
	export type Row = {
		key: string;
		sem: string;
		name: string;
		look: Look;
		word: string;
		href: string;
	};
</script>

<script lang="ts">
	// "What's switched on" on Setup: a row per switch, each linking to the card that changes it,
	// with a word and an icon for its state (off is neutral, never red). `wide` puts the rows in
	// two columns from 900px; narrow keeps one.
	import { IconTile } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';

	let { rows, wide }: { rows: Row[]; wide: boolean } = $props();

	const LOOK = {
		on: { icon: 'check', hue: 'ok' },
		waiting: { icon: 'clock', hue: 'warn' },
		off: { icon: 'clock', hue: 'neutral' }
	} as const;
</script>

<ul class="sw" class:wide>
	{#each rows as r (r.key)}
		<li>
			<a href={r.href}>
				<IconTile sem={r.sem} size="sm" />
				<span class="nm">{r.name}</span>
				<span class="st" data-hue={LOOK[r.look].hue}>
					<Icon name={LOOK[r.look].icon} size={14} stroke={2.4} />{r.word}
				</span>
			</a>
		</li>
	{/each}
</ul>

<style>
	.sw {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2) var(--s-5);
	}
	.sw a {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-h, var(--tap));
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-md);
		color: var(--ink);
		text-decoration: none;
		transition: background-color var(--dur-2) var(--ease-out);
	}
	.sw a:hover {
		background: var(--sf2);
	}
	.sw a:focus-visible {
		outline: 2px solid var(--acc);
		outline-offset: 2px;
	}
	.nm {
		flex: 1;
		min-width: 0;
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.st {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		flex: none;
		padding: 2px var(--s-3);
		border-radius: var(--r-pill);
		background: var(--huebg);
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: 700;
	}
	.st :global(svg) {
		color: var(--hue);
	}
	@media (min-width: 900px) {
		.sw.wide {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
