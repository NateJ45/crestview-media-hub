<script lang="ts">
	// A lesson's "Watch on Churchfront" card: each video a 44px row that opens in a new tab, with
	// a word on the login it needs and a link to how to join.
	import Icon from '#lib/components/Icon.svelte';
	import { Card } from '#lib/components/ui/index.js';

	let { links }: { links: { label: string; href: string }[] } = $props();
</script>

<Card tone="sky" title="Watch on Churchfront" level={2}>
	<p class="note">
		A short video on the same idea. It opens in a new tab and needs your Churchfront login (<a
			href="/my/learn/library?kind=churchfront"
		>
			how to join
		</a>).
	</p>
	<ul class="links" role="list">
		{#each links as link (link.href)}
			<li>
				<a href={link.href} target="_blank" rel="noopener">
					<Icon name="play" size={20} />
					<span class="label">{link.label}</span>
					<span class="visually-hidden">(opens in a new tab)</span>
					<Icon name="external" size={16} />
				</a>
			</li>
		{/each}
	</ul>
</Card>

<style>
	.note {
		margin: 0 0 var(--s-3);
		color: var(--ink2);
	}
	.links {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: var(--s-2);
	}
	.links a {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: 44px;
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		font-weight: var(--w-semi);
		text-decoration: none;
		transition: background-color var(--dur-1) var(--press);
	}
	.label {
		flex: 1;
	}
	.links a:hover,
	.links a:focus-visible {
		background: var(--sf2);
	}
</style>
