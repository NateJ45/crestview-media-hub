<script lang="ts">
	// Troubleshooting: large "Something is wrong" rows, tall, the whole row one link, in columns of at
	// least 22rem. The help door (DESIGN.md "One help door") leads when the person has it.
	import Icon from '../Icon.svelte';
	import { Card } from '#lib/components/ui/index.js';

	type Fix = { id: string | number; slug: string; title: string; summary?: string | null };
	let { fixes, door = false }: { fixes: Fix[]; door?: boolean } = $props();
</script>

<Card title="Troubleshooting" tone="warn" pad="md">
	<ul class="fixes">
		{#if door}
			<li class="door">
				<a class="fix" href="/my/help">
					<span class="f-ic"><Icon name="wrench" size={24} /></span>
					<span class="f-tx">
						<span class="f-t">Something's wrong right now?</span>
						<span class="f-m">Quick cards for your job, then these guides</span>
					</span>
					<span class="f-go" aria-hidden="true"><Icon name="chevron" size={20} /></span>
				</a>
			</li>
		{/if}
		{#each fixes as p (p.id)}
			<li>
				<a class="fix" href="/wiki/{p.slug}">
					<span class="f-tx">
						<span class="f-t">{p.title}</span>
						{#if p.summary}<span class="f-m">{p.summary}</span>{/if}
					</span>
					<span class="f-go" aria-hidden="true"><Icon name="chevron" size={20} /></span>
				</a>
			</li>
		{/each}
	</ul>
</Card>

<style>
	.fixes {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
		gap: var(--s-3);
	}
	.door {
		grid-column: 1 / -1;
	}
	.fix {
		display: flex;
		align-items: center;
		gap: var(--s-4);
		min-height: 72px;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--ring-firm);
		color: var(--ink);
		text-decoration: none;
		transition:
			box-shadow var(--dur-1) var(--press),
			background-color var(--dur-1) var(--press);
	}
	.door .fix {
		min-height: 80px;
		box-shadow: var(--ring-warn);
	}
	@media (hover: hover) {
		.fix:hover {
			background: var(--sf2);
		}
	}
	.fix:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	.f-ic {
		flex-shrink: 0;
		display: inline-grid;
		place-items: center;
		width: 48px;
		height: 48px;
		border-radius: var(--r-sm);
		background: var(--warnbg);
		color: var(--warn);
	}
	.f-tx {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
	}
	.f-t {
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
	}
	.f-m {
		font-size: var(--t-sm);
		color: var(--ink2);
		line-height: var(--lh-body);
	}
	.f-go {
		flex-shrink: 0;
		display: inline-flex;
		color: var(--ink3);
	}
	@media (prefers-reduced-motion: reduce) {
		.fix {
			transition: none;
		}
	}
</style>
