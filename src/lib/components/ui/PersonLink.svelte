<script lang="ts">
	// A person by name: their avatar, then the rota name, as a link to their profile when `href`
	// is given (the team directory, or the reader's own details), plain text otherwise. The reader
	// themself reads "Name (you)" in bold. Beside a JobCell in a list row it takes the rest of the
	// line and shortens a long name, so job and person never wrap apart. A 40px target (44px on
	// touch); the name underlines on hover and focus. DESIGN.md "Person link".
	import Avatar from './Avatar.svelte';

	let {
		name,
		href,
		you = false,
		size = 32
	}: { name: string; href?: string; you?: boolean; size?: 24 | 32 } = $props();
</script>

<svelte:element this={href ? 'a' : 'span'} class="pl s{size}" {href}>
	<Avatar {name} {size} />
	{#if you}<strong class="nm">{name} (you)</strong>{:else}<span class="nm">{name}</span>{/if}
</svelte:element>

<style>
	.pl {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		flex: 1 1 0;
		min-width: 0;
		min-height: 40px;
		color: inherit;
		text-decoration: none;
		border-radius: var(--r-sm);
	}
	.pl.s24 {
		flex: 0 1 auto;
		gap: var(--s-1);
		min-height: 32px;
	}
	.nm {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	a.pl:hover .nm,
	a.pl:focus-visible .nm {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	/* The touch target is 44px at least, without growing the row (the 24px avatar variant too). */
	a.pl {
		position: relative;
	}
	a.pl::after {
		content: '';
		position: absolute;
		inset: calc(-1 * var(--s-2)) 0;
	}
	@media (pointer: coarse) {
		a.pl,
		a.pl.s24 {
			min-height: 44px;
		}
	}
</style>
