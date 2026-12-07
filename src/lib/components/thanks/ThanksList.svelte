<script lang="ts">
	import { churchDay } from '#lib/church-clock.js';
	// Thanks, newest first: for the receiver (from the leaders) and, with `canArchive`, on a person's
	// page. A row is the leader's words (two lines, then "Read more" in place) and one 13px line
	// under them, "From Pat, Dec 3". The receiver's list says once, above it, who sees thanks.
	// No counts, no share. Archive hides a thanks from the person; nothing is deleted.
	import { invalidateAll } from '$app/navigation';
	import Icon from '../Icon.svelte';
	import { Button, EmptyState } from '../ui/index.js';
	import Clamp from '../ui/Clamp.svelte';
	import { reasonInfo, type Thanks } from '#lib/thanks.js';
	import { shortDate } from '#lib/team.js';
	import { appear, leave, listFlip } from '#lib/motion.js';
	import { toast } from '#lib/toast.svelte.js';

	let {
		thanks,
		canArchive = false,
		compact = false
	}: {
		thanks: Thanks[];
		canArchive?: boolean;
		/** One short row each, leading with who it went to (the recap). */
		compact?: boolean;
	} = $props();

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
	<EmptyState variant="line" title="Nothing yet." />
{:else}
	{#if !canArchive && !compact}
		<p class="privacy">Only you and the leaders see your thanks.</p>
	{/if}
	<ul class:compact>
		{#each thanks as t (t.id)}
			<li animate:listFlip in:appear out:leave>
				<span class="tile"><Icon name={reasonInfo(t.reason).icon} size={18} /></span>
				<span class="words">
					<strong>{compact ? `${t.to}: ` : ''}{reasonInfo(t.reason).label}</strong>
					{#if t.note}
						{#if compact}
							<span class="note">{t.note}</span>
						{:else}
							<span class="note"><Clamp lines={2}>{t.note}</Clamp></span>
						{/if}
					{/if}
					<small class:visually-hidden={compact}>
						From {t.from}, {shortDate(churchDay(t.createdAt))}{#if t.sunday}. For {shortDate(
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
	.privacy {
		margin: 0 0 var(--s-3);
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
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
	ul.compact {
		grid-template-columns: minmax(0, 1fr);
		gap: 0;
		max-height: 18rem;
		overflow-y: auto;
	}
	ul.compact li {
		align-items: center;
		padding: var(--s-1) 0;
		border-width: 0 0 1px;
		border-radius: 0;
	}
	ul.compact .tile {
		width: 1.75rem;
		height: 1.75rem;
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
		gap: var(--s-h);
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
		line-height: var(--lh-snug);
	}
</style>
