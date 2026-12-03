<script lang="ts">
	// A titled, numbered step rail: circles joined by a line, each step a sentence. Used for
	// "What happens next" beside a form. Put it inside a Card; import it by path (not in the kit index).
	let {
		title,
		steps,
		headingLevel = 2
	}: { title: string; steps: string[]; headingLevel?: 2 | 3 } = $props();
</script>

<svelte:element this={`h${headingLevel}`} class="rail-h">{title}</svelte:element>
<ol class="rail">
	{#each steps as step, i (step)}
		<li>
			<span class="num" aria-hidden="true">{i + 1}</span>
			<p><span class="visually-hidden">Step {i + 1}: </span>{step}</p>
		</li>
	{/each}
</ol>

<style>
	.rail-h {
		margin: 0 0 var(--s-4);
		font-size: var(--t-md);
	}
	.rail {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0;
	}
	.rail li {
		position: relative;
		display: grid;
		grid-template-columns: 2.25rem minmax(0, 1fr);
		gap: var(--s-3);
		padding-bottom: var(--s-5);
	}
	.rail li:last-child {
		padding-bottom: 0;
	}
	/* The line that joins one circle to the next. */
	.rail li:not(:last-child)::before {
		content: '';
		position: absolute;
		left: calc(1.125rem - 1px); /* raw-ok: lines up with the step marker */
		top: 2.25rem; /* raw-ok: lines up with the step marker */
		bottom: var(--s-1);
		width: 2px;
		background: var(--ln);
	}
	.num {
		display: grid;
		place-items: center;
		width: 2.25rem;
		height: 2.25rem;
		border-radius: 50%;
		background: var(--sf2);
		border: 2px solid var(--ln);
		color: var(--ink);
		font-weight: var(--w-bold);
		font-size: var(--t-sm);
	}
	.rail p {
		margin: 0;
		padding-top: var(--s-1);
		overflow-wrap: anywhere;
	}
</style>
