<script lang="ts">
	// "Something worrying?": a button that opens a sheet of plain steps (the youth-worry list).
	// No form and nothing stored: it only shows the lines. Roles, never names.
	import { Button, Sheet } from '#lib/components/ui/index.js';

	let { lines }: { lines: { id: string; text: string; hint?: string | null }[] } = $props();
	let open = $state(false);
</script>

<Button variant="secondary" icon="info" onclick={() => (open = true)}>Something worrying?</Button>

<Sheet bind:open title="Something worrying?">
	<div class="stack">
		<p class="quiet">Nothing here is sent or saved. These are the steps to follow.</p>
		<ol class="steps">
			{#each lines as l (l.id)}
				<li>
					<strong>{l.text}</strong>
					{#if l.hint}<span class="hint">{l.hint}</span>{/if}
				</li>
			{/each}
		</ol>
	</div>
</Sheet>

<style>
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.steps {
		display: grid;
		gap: var(--s-3);
		margin: 0;
		padding-left: 1.3em;
	}
	.steps li {
		display: list-item;
		padding-left: var(--s-1);
		overflow-wrap: anywhere;
	}
	.hint {
		display: block;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
