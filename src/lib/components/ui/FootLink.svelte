<script lang="ts">
	// One onward link at the foot of a card ("Order of service"): icon, words, chevron, above a
	// hairline. The card body is a column, so it sits at the bottom and lines up across a row of
	// cards. Use a header `link` on Card for "View all"; this is for a card that already has a
	// header action. DESIGN.md "Foot link".
	import type { ComponentProps } from 'svelte';
	import Icon from '../Icon.svelte';

	type IconName = ComponentProps<typeof Icon>['name'];

	let { href, label, icon = 'list' }: { href: string; label: string; icon?: IconName } = $props();
</script>

<a class="fl press" {href}>
	<Icon name={icon} size={18} />
	<span>{label}</span>
	<Icon name="chevron" size={18} />
</a>

<style>
	.fl {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 40px;
		margin-top: auto;
		padding-top: var(--s-2);
		border-top: 1px solid var(--ln);
		color: var(--acc);
		font-weight: var(--w-semi);
		text-decoration: none;
	}
	.fl span {
		flex: 1;
	}
	.fl:hover span,
	.fl:focus-visible span {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	@media (pointer: coarse) {
		.fl {
			min-height: 44px;
		}
	}
</style>
