<script lang="ts">
	// For the team: sign in if you are on the rota, and a card for everyone else.
	import type { SignInBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';

	let { block }: { block: SignInBlock } = $props();
	// One icon per perk, in order (decorative; the words carry the meaning).
	const icons = ['calendar', 'list', 'user'] as const;
</script>

<div class="grid-main layout" id={block.id}>
	<Card pad="lg" label={block.title}>
		<h2 class="card-h">{block.title}</h2>
		<p class="help">{block.text}</p>
		<ul class="perks">
			{#each block.perks as text, i (text)}
				<li>
					<span class="ic" aria-hidden="true">
						<Icon name={icons[i % icons.length]} size={22} />
					</span>{text}
				</li>
			{/each}
		</ul>
		<div><Button href={block.button.href} size="lg" icon="mail">{block.button.label}</Button></div>
	</Card>
	<Card tone="tint" label={block.otherTitle}>
		<h2 class="card-h small">{block.otherTitle}</h2>
		<p class="help">{block.otherText}</p>
		<div>
			<Button href={block.otherButton.href} variant="secondary">{block.otherButton.label}</Button>
		</div>
	</Card>
</div>

<style>
	.layout {
		margin-bottom: var(--s-12);
	}
	.card-h {
		font-family: var(--sans);
		font-weight: var(--w-bold);
		font-size: var(--t-lg);
	}
	.card-h.small {
		font-family: var(--sans);
		font-weight: var(--w-bold);
		font-size: var(--t-md);
	}
	.help {
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.perks {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
	}
	.perks li {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		color: var(--ink);
	}
	.ic {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		flex: none;
		border-radius: var(--r-sm);
		background: var(--accbg);
		color: var(--acc);
	}
</style>
