<script lang="ts">
	// "Help for this job": up to three links beside the work, the Academy guides and the help
	// cards for the job (picked in src/lib/help-links.ts, never hard-coded). Nothing at all when
	// there is no match. From 720px the list is open; on a phone it is one header row with the
	// count and "Show help" opens it, so it never pushes the work down.
	import { ListRow, Card, Button } from '../ui/index.js';
	import type { HelpLink } from '#lib/help-links.js';

	let {
		links,
		id = 'help-links',
		title = 'Help for this job'
	}: {
		links: HelpLink[];
		id?: string;
		/** The card's heading (This Sunday says "More help", its guide being on the page already). */
		title?: string;
	} = $props();

	let open = $state(
		typeof matchMedia === 'undefined' ? true : !matchMedia('(max-width: 719.98px)').matches
	);
</script>

{#if links.length}
	<Card {title} figure={links.length} pad="flush" label={title}>
		{#snippet action()}
			<span class="narrow">
				<Button
					size="sm"
					variant="quiet"
					aria-expanded={open}
					aria-controls={id}
					onclick={() => (open = !open)}
				>
					{open ? 'Hide help' : 'Show help'}
				</Button>
			</span>
		{/snippet}
		<ul class="ui-list hl" class:open {id}>
			{#each links as l (l.href)}
				<ListRow title={l.title} meta={l.kind === 'card' ? 'Help card' : 'Guide'} href={l.href} />
			{/each}
		</ul>
	</Card>
{/if}

<style>
	.narrow {
		display: none;
	}
	@media (max-width: 719.98px) {
		.narrow {
			display: contents;
		}
		.hl:not(.open) {
			display: none;
		}
	}
</style>
