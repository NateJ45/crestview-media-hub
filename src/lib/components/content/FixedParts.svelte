<script lang="ts">
	// The part of an email (or any mixed form) that the hub writes itself, shown in its place
	// between the fields a person types in (DESIGN.md "Email words"). It must never look like a
	// field: no white box, no input edge. A dashed edge on the page colour, a lock, and a
	// heading that says who writes it. The parts are listed in the order they appear.
	import Icon from '#lib/components/Icon.svelte';

	let {
		title = 'The hub writes this part',
		note = 'Filled in for each person when the email is built. It cannot be changed or taken out here.',
		parts
	}: { title?: string; note?: string; parts: readonly string[] } = $props();

	const uid = $props.id();
</script>

<section class="fx" aria-labelledby="{uid}-t">
	<div class="head">
		<span class="lock" aria-hidden="true"><Icon name="lock" size={16} /></span>
		<div>
			<h3 id="{uid}-t">{title}</h3>
			<p>{note}</p>
		</div>
	</div>
	<ol>
		{#each parts as part, i (i)}
			<li>{part}</li>
		{/each}
	</ol>
</section>

<style>
	.fx {
		padding: var(--s-4);
		border: 1px dashed var(--ln2);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.head {
		display: flex;
		gap: var(--s-3);
		align-items: flex-start;
	}
	.lock {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--s-8);
		height: var(--s-8);
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--ring);
		color: var(--ink2);
	}
	h3 {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
	}
	.head p {
		margin: var(--s-h) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	ol {
		display: grid;
		gap: var(--s-1);
		margin: var(--s-3) 0 0;
		padding: var(--s-3) 0 0 var(--s-6);
		border-top: 1px dashed var(--ln2);
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	li::marker {
		color: var(--ink3);
		font-variant-numeric: tabular-nums;
	}
</style>
