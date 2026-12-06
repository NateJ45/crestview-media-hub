<script lang="ts">
	// Something's wrong (2026-12-05 polish): one calm card in the guides home's side column
	// instead of a full-width tinted band. The help door (DESIGN.md "One help door") leads as a
	// warm button when the person has it, then the troubleshooting guides as plain rows, so the
	// way to the right fix is one tap from the top of the page without shouting over it.
	import Icon from '../Icon.svelte';
	import { Card } from '#lib/components/ui/index.js';

	type Fix = { id: string | number; slug: string; title: string; summary?: string | null };
	let { fixes, door = false }: { fixes: Fix[]; door?: boolean } = $props();
</script>

<Card title="Something's wrong?" sem="help" pad="flush" tour="guides-trouble">
	{#if door}
		<a class="door" href="/my/help">
			<span class="d-ic"><Icon name="wrench" size={20} /></span>
			<span class="d-tx">
				<span class="d-t">Fix it now</span>
				<span class="d-m">Quick cards for your job</span>
			</span>
			<Icon name="arrow-right" size={18} />
		</a>
	{/if}
	<ul class="fixes" aria-label="Troubleshooting guides">
		{#each fixes as p (p.id)}
			<li>
				<a class="fix" href="/wiki/{p.slug}">
					<span class="f-t">{p.title}</span>
					<span class="f-go" aria-hidden="true"><Icon name="chevron" size={16} /></span>
				</a>
			</li>
		{/each}
	</ul>
</Card>

<style>
	.door {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		margin: 0 var(--s-4) var(--s-2);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--warnbg);
		box-shadow: var(--ring-warn);
		color: var(--ink);
		text-decoration: none;
		transition: box-shadow var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.door:hover {
			box-shadow: var(--ring-warn), var(--elev-raised);
		}
	}
	.d-ic {
		flex-shrink: 0;
		display: inline-grid;
		place-items: center;
		width: var(--s-10);
		height: var(--s-10);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--warn);
	}
	.d-tx {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.d-t {
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
	}
	.d-m {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.fixes {
		list-style: none;
		margin: 0;
		padding: 0 var(--s-2) var(--s-2);
	}
	.fix {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-2);
		border-radius: var(--r-sm);
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-decoration: none;
		transition: background-color var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.fix:hover {
			background: var(--sf2);
			color: var(--acc);
		}
	}
	.door:focus-visible,
	.fix:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	.f-t {
		flex: 1;
		min-width: 0;
	}
	.f-go {
		display: inline-flex;
		color: var(--ink3);
	}
	@media (prefers-reduced-motion: reduce) {
		.door,
		.fix {
			transition: none;
		}
	}
</style>
