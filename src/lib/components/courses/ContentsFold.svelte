<script lang="ts">
	// "On this page", folded above a lesson's text while the page aside sits under it (a phone):
	// one 44px row that opens the same contents list the aside shows beside the text.
	import type { ComponentProps } from 'svelte';
	import OnThisPage from '#lib/components/wiki/OnThisPage.svelte';

	let { headings }: { headings: ComponentProps<typeof OnThisPage>['headings'] } = $props();
</script>

<details class="otp pa-folded-only">
	<summary>On this page</summary>
	<OnThisPage {headings} />
</details>

<style>
	.otp {
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
	}
	.otp summary {
		display: flex;
		align-items: center;
		min-height: var(--tap);
		padding: 0 var(--card-pad);
		border-radius: var(--r-lg);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.otp summary:focus-visible {
		outline: 2px solid var(--acc);
		outline-offset: 1px;
	}
</style>
