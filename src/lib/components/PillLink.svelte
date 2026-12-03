<script lang="ts">
	// The big rounded call-to-action link with an arrow. `bg` and `ink` take token
	// values, for example "var(--soundsolid)".
	import Icon from './Icon.svelte';

	let {
		href,
		bg = 'var(--btn)',
		ink = 'var(--btnink)',
		children
	}: { href: string; bg?: string; ink?: string; children: import('svelte').Snippet } = $props();

	const external = $derived(/^https?:\/\//.test(href));
</script>

<a
	{href}
	class="tap pill"
	style:background={bg}
	style:color={ink}
	target={external ? '_blank' : undefined}
	rel={external ? 'noopener' : undefined}
>
	<span>{@render children()}</span>
	<Icon name="arrow-right" size={20} stroke={2.2} />
</a>

<style>
	.pill {
		min-height: 54px;
		padding: var(--s-2h) var(--s-6);
		border-radius: var(--r-pill);
		font-size: var(--t-base);
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
		text-align: center;
		text-decoration: none;
	}
	.pill :global(svg) {
		flex-shrink: 0;
	}
</style>
