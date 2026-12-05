<script lang="ts">
	// "Your answers": what a form is about to send, as label over value rows in a card beside it
	// (the aside of a `.split.form-aside`). A row with no value yet says "Not picked yet" in the
	// quiet ink (never red: it is not an error until the form is sent). It is a wide-screen
	// extra: once the split stacks, the card would sit under the send button, so it is not drawn.
	// DESIGN.md "Volunteer forms".
	import { Card } from '#lib/components/ui/index.js';

	let {
		rows,
		title = 'Your answers'
	}: { rows: { label: string; value: string }[]; title?: string } = $props();
</script>

<div class="wide">
	<Card {title} sem="dates" pad="flush">
		<dl class="ans" aria-live="polite">
			{#each rows as r (r.label)}
				<div>
					<dt>{r.label}</dt>
					<dd class:empty={!r.value}>{r.value || 'Not picked yet'}</dd>
				</div>
			{/each}
		</dl>
	</Card>
</div>

<style>
	@container split (max-width: 51.999rem) {
		.wide {
			display: none;
		}
	}
	.ans {
		margin: 0;
	}
	.ans > div {
		display: grid;
		gap: var(--s-h);
		padding: var(--s-3) var(--card-pad, var(--s-5));
		border-bottom: 1px solid var(--ln);
	}
	.ans > div:last-child {
		border-bottom: 0;
	}
	dt {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	dd {
		margin: 0;
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.empty {
		color: var(--ink3);
		font-weight: var(--w-regular);
	}
</style>
