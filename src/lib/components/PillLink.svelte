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
		padding: 10px 24px;
		border-radius: 999px;
		font-size: 17px;
		font-weight: 700;
		line-height: 1.3;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		text-align: center;
		text-decoration: none;
	}
	.pill :global(svg) {
		flex-shrink: 0;
	}
</style>
