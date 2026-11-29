<script lang="ts">
	// Thanks, newest first: for the receiver ("from your coordinators") and, with `canArchive`,
	// on a person's page. Archive hides it from the person; nothing is deleted.
	import { invalidateAll } from '$app/navigation';
	import Icon from '../Icon.svelte';
	import { Button, EmptyState } from '../ui/index.js';
	import { reasonInfo, type Thanks } from '#lib/thanks.js';
	import { shortDate } from '#lib/team.js';
	import { appear, leave, listFlip } from '#lib/motion.js';
	import { toast } from '#lib/toast.svelte.js';

	let { thanks, canArchive = false }: { thanks: Thanks[]; canArchive?: boolean } = $props();

	async function archive(id: string) {
		const r = await fetch('/admin/thanks', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ archive: id })
		}).catch(() => null);
		if (!r?.ok) return toast.show({ message: 'That could not be archived.', tone: 'error' });
		toast.show({ message: 'Archived. It no longer shows to them.', tone: 'ok' });
		await invalidateAll();
	}
</script>

{#if !thanks.length}
	<EmptyState title="No thanks yet" icon="heart" compact />
{:else}
	<ul>
		{#each thanks as t (t.id)}
			<li animate:listFlip in:appear out:leave>
				<span class="tile"><Icon name={reasonInfo(t.reason).icon} size={18} /></span>
				<span class="words">
					<strong>{reasonInfo(t.reason).label}</strong>
					{#if t.note}<span class="note">{t.note}</span>{/if}
					<small>
						From {t.from}, {shortDate(t.createdAt.slice(0, 10))}{#if t.sunday}. For {shortDate(
								t.sunday
							)}{/if}
					</small>
				</span>
				{#if canArchive}
					<Button variant="quiet" size="sm" onclick={() => archive(t.id)}>Archive</Button>
				{/if}
			</li>
		{/each}
	</ul>
{/if}

<style>
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		min-width: 0;
		padding: var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
	}
	.tile {
		display: grid;
		place-items: center;
		flex: none;
		width: 2.25rem;
		height: 2.25rem;
		border-radius: var(--r-sm);
		background: color-mix(in srgb, var(--game-orchid) 14%, var(--sf));
		color: var(--game-orchid);
	}
	.words {
		display: grid;
		gap: 2px;
		flex: 1;
		min-width: 0;
	}
	.note {
		color: var(--ink2);
		overflow-wrap: anywhere;
	}
	small {
		color: var(--ink3);
		font-size: var(--t-xs);
	}
</style>
