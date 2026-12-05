<script lang="ts">
	// "Assigned to you" rows on the Academy home (docs/REFERENCE.md "Assigned learning", DESIGN.md "Assigned
	// learning"): the title is the link, one muted line of kind, state, progress and date, the
	// leader's note under it. Only a link gets a button (Mark done / Not done after all).
	// Words are neutral; nothing here is red.
	import { enhance } from '$app/forms';
	import { Button } from '#lib/components/ui/index.js';
	import Hidden from '#lib/components/ui/Hidden.svelte';
	import {
		KIND_WORDS,
		STATE_WORDS,
		type AssignKind,
		type AssignState
	} from '#lib/learning-assign.js';

	let {
		items
	}: {
		items: {
			id: string;
			kind: AssignKind;
			title: string;
			href: string;
			state: AssignState;
			detail: string;
			dueWords: string;
			note: string;
			linkDoneAt: string | null;
		}[];
	} = $props();
</script>

<ul class="assigned">
	{#each items as it (it.id)}
		<li>
			<div class="what">
				<a
					class="t"
					href={it.href}
					target={it.kind === 'link' ? '_blank' : undefined}
					rel={it.kind === 'link' ? 'noopener noreferrer' : undefined}
				>
					{it.title}{#if it.kind === 'link'}<span class="visually-hidden">
							(opens in a new tab)
						</span>{/if}
				</a>
				<span class="meta">
					{[KIND_WORDS[it.kind], STATE_WORDS[it.state], it.detail, it.dueWords]
						.filter(Boolean)
						.join(' · ')}
				</span>
				{#if it.note}<span class="meta">{it.note}</span>{/if}
			</div>
			{#if it.kind === 'link'}
				<form method="POST" action="?/tick" use:enhance>
					<Hidden fields={{ id: it.id, done: it.linkDoneAt ? '0' : '1' }} />
					<Button type="submit" variant="secondary" size="sm">
						{it.linkDoneAt ? 'Not done after all' : 'Mark done'}
					</Button>
				</form>
			{/if}
		</li>
	{/each}
</ul>

<style>
	.assigned {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.assigned > li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		padding: var(--s-3) var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.assigned > li:first-child {
		border-top: 0;
	}
	.what {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.t {
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.meta {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	@media (max-width: 479.98px) {
		.assigned > li {
			flex-direction: column;
			align-items: stretch;
		}
	}
</style>
