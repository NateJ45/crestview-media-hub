<script lang="ts">
	// The one back affordance on a sub-page (M20, DESIGN.md "Back link"): "‹ Parent", a chevron
	// and the parent's name. Under 640px the chevron sits in a round tile, the shape the phone
	// header's back has always had. Never a trail of crumbs, never a slash path. `PageHeader`,
	// `SlimHeader` and a guide's header draw it; a page never draws its own.
	import Icon from '../Icon.svelte';

	let { href, label }: { href: string; label: string } = $props();
</script>

<a class="back press" {href}>
	<span class="flip" aria-hidden="true"><Icon name="chevron" size={20} /></span>{label}
</a>

<style>
	.back {
		display: inline-flex;
		align-self: flex-start;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-decoration: none;
		color: var(--ink2);
		transition: color var(--dur-1) var(--ease-out);
	}
	.back:hover {
		color: var(--acc);
	}
	.back:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
		border-radius: var(--r-sm);
	}
	.flip {
		display: inline-flex;
		transform: scaleX(-1);
	}
	@media (max-width: 639.98px) {
		.flip {
			width: var(--btn-h);
			height: var(--btn-h);
			align-items: center;
			justify-content: center;
			border-radius: var(--r-pill);
			background: var(--sf2);
			color: var(--ink);
		}
	}
</style>
