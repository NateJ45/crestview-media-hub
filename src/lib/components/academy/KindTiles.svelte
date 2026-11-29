<script lang="ts" module>
	import type { SectionIcon as IconName, SectionTone } from '#lib/wiki/sections.js';

	export interface Kind {
		href: string;
		title: string;
		/** One short line: how many, or what it is for. */
		meta: string;
		icon: IconName | 'play' | 'video';
		tone: SectionTone;
	}
</script>

<script lang="ts">
	// Every kind of help in the Academy, one tile each: icon, name and a line under it. A grid
	// of links (two across on a phone), not a menu strip.
	import Icon from '../Icon.svelte';
	import { Card } from '../ui/index.js';

	let { kinds }: { kinds: Kind[] } = $props();
</script>

<h2 id="kinds-h" class="h">Browse</h2>
<ul class="kinds" role="list" aria-labelledby="kinds-h">
	{#each kinds as k (k.title)}
		<li>
			<Card href={k.href} pad="md">
				<span class="tile">
					<span class="ic {k.tone}" aria-hidden="true"><Icon name={k.icon} size={22} /></span>
					<span class="t">{k.title}</span>
					<span class="m">{k.meta}</span>
				</span>
			</Card>
		</li>
	{/each}
</ul>

<style>
	.h {
		margin: 0 0 var(--s-3);
		font-size: var(--t-lg);
		font-weight: 700;
	}
	.kinds {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--gutter);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		min-width: 0;
	}
	/* Two tiles across would break "Troubleshooting" mid-word on the narrowest phones and in
	   Large text, so those get one column. */
	@media (max-width: 359px) {
		.kinds {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	@media (max-width: 639px) {
		:global(:root[data-text='large']) .kinds {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	@media (min-width: 640px) {
		.kinds {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	.tile {
		display: grid;
		align-content: start;
		justify-items: start;
		gap: var(--s-2);
	}
	@media (min-width: 640px) {
		.tile {
			grid-template-columns: auto minmax(0, 1fr);
			column-gap: var(--s-3);
			row-gap: 2px;
		}
		.tile .ic {
			grid-row: span 2;
		}
	}
	.ic {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 40px;
		height: 40px;
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink2);
	}
	.ic.info {
		background: var(--accbg);
		color: var(--acc);
	}
	.ic.warn {
		background: var(--warnbg);
		color: var(--warn);
	}
	.t {
		font-weight: 700;
		line-height: 1.3;
		color: var(--ink);
		overflow-wrap: anywhere;
		hyphens: auto;
	}
	.m {
		font-size: var(--t-sm);
		line-height: 1.4;
		color: var(--ink2);
	}
</style>
