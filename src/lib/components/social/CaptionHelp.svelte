<script lang="ts">
	// The two folds under the caption: hooks to start with and caption formulas.
	import EditThis from '#lib/components/content/EditThis.svelte';
	import { Button } from '#lib/components/ui/index.js';

	let {
		hooks,
		captions,
		onuse,
		editHooks = null,
		editCaptions = null
	}: {
		hooks: { id: string; text: string }[];
		captions: { id: string; title: string; shape: string; example?: string | null }[];
		onuse: (text: string) => void;
		/** Where to change the hooks and the caption formulas, for whoever may (else null). */
		editHooks?: string | null;
		editCaptions?: string | null;
	} = $props();
</script>

{#if hooks.length}
	<details class="fold">
		<summary>Hooks to start with</summary>
		<ul class="hooks">
			{#each hooks as h (h.id)}
				<li>
					<span>{h.text}</span>
					<Button type="button" size="sm" variant="quiet" onclick={() => onuse(h.text)}>
						Use<span class="visually-hidden">: {h.text}</span>
					</Button>
				</li>
			{/each}
		</ul>
		{#if editHooks}<EditThis href={editHooks} label="Edit the hooks" />{/if}
	</details>
{/if}
{#if captions.length}
	<details class="fold">
		<summary>Caption formulas</summary>
		<dl class="formulas">
			{#each captions as c (c.id)}
				<dt>{c.title}</dt>
				<dd>
					{c.shape}
					{#if c.example}<span class="example">For example: {c.example}</span>{/if}
				</dd>
			{/each}
		</dl>
		{#if editCaptions}<EditThis href={editCaptions} label="Edit the formulas" />{/if}
	</details>
{/if}

<style>
	.fold {
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		padding: var(--s-2) var(--s-3);
	}
	.fold summary {
		min-height: 40px;
		display: flex;
		align-items: center;
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.hooks {
		display: grid;
		gap: var(--s-2);
		margin: var(--s-2) 0 0;
		padding: 0;
		list-style: none;
	}
	.hooks li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
	}
	.formulas {
		margin: var(--s-2) 0 0;
	}
	.formulas dt {
		font-weight: var(--w-semi);
	}
	.formulas dd {
		margin: 0 0 var(--s-3);
		color: var(--ink2);
	}
	.example {
		display: block;
		font-size: var(--t-sm);
	}
</style>
