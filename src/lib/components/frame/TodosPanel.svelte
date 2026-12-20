<script lang="ts">
	// The To-dos side panel (DESIGN.md "The right rail"): yours, then the ones nobody has taken. It
	// reads /my/panel/todos when it opens, and ticking or taking one posts to the page's own actions,
	// so the rules stay in one place. Adding, editing and everyone's list are the full page's.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { invalidate } from '$app/navigation';
	import { Button, EmptyState } from '../ui/index.js';
	import { postQuietly } from '../notices/send.js';
	import { NETWORK_WORDS } from '#lib/forms/enhance.js';
	import { listFlip, rise } from '#lib/motion.js';
	import { toast } from '#lib/toast.svelte.js';

	type Row = { id: string; title: string; when: string };
	type Todos = { mine: Row[]; open: Row[]; moreOpen: number };

	let todos = $state<Todos | null>(null);
	let failed = $state(false);
	let busy = $state('');

	async function load() {
		try {
			const res = await fetch('/my/panel/todos', { headers: { accept: 'application/json' } });
			if (!res.ok) throw new Error(String(res.status));
			todos = (await res.json()) as Todos;
			failed = false;
		} catch {
			failed = true;
		}
	}
	onMount(load);

	async function act(op: 'done' | 'reopen' | 'take', row: Row): Promise<boolean> {
		const r = await postQuietly(`/my/todos?/${op}&id=${encodeURIComponent(row.id)}`, {});
		if (r.type === 'success') return true;
		const words = r.type === 'failure' ? (r.data as { message?: string })?.message : null;
		toast.show({ message: words ?? 'That did not save.', tone: 'error' });
		return false;
	}
	async function press(op: 'done' | 'take', row: Row) {
		if (busy) return;
		busy = row.id;
		try {
			const ok = await act(op, row);
			await load();
			if (!ok) return;
			// The full page, if it is the one behind the panel, follows.
			if (page.url.pathname === '/my/todos') await invalidate('rota:data');
			toast.show({
				message: op === 'done' ? 'Done. Thank you.' : 'It is yours.',
				tone: 'ok',
				undo:
					op === 'done'
						? async () => {
								if (!(await act('reopen', row))) throw new Error('That could not be undone.');
								await load();
							}
						: undefined
			});
		} catch {
			toast.show({ message: NETWORK_WORDS, tone: 'error' });
		} finally {
			busy = '';
		}
	}
</script>

{#snippet group(label: string, rows: Row[], op: 'done' | 'take')}
	<section aria-label={label}>
		<h3>{label} <span class="n">{rows.length}</span></h3>
		<ul>
			{#each rows as row (row.id)}
				<li animate:listFlip in:rise>
					<span class="words">
						<span class="title">{row.title}</span>
						<span class="when">{row.when}</span>
					</span>
					<Button
						variant="secondary"
						size="sm"
						busy={busy === row.id}
						onclick={() => press(op, row)}
						aria-label="{op === 'done' ? 'Mark done' : 'Take it'}: {row.title}"
					>
						{op === 'done' ? 'Mark done' : 'Take it'}
					</Button>
				</li>
			{/each}
		</ul>
	</section>
{/snippet}

{#if failed}
	<p class="quiet" role="status">Your to-dos did not load. Check your connection.</p>
	<div><Button variant="secondary" onclick={load}>Try again</Button></div>
{:else if !todos}
	<p class="quiet" role="status">Loading your to-dos.</p>
{:else if !todos.mine.length && !todos.open.length}
	<EmptyState title="Nothing to do" icon="check" compact>
		To-dos given to you, and ones anyone can take, show here.
	</EmptyState>
{:else}
	{#if todos.mine.length}{@render group('Yours', todos.mine, 'done')}{/if}
	{#if todos.open.length}{@render group('Anyone can take', todos.open, 'take')}{/if}
	{#if todos.moreOpen}<p class="quiet">And {todos.moreOpen} more on the full list.</p>{/if}
{/if}

<style>
	h3 {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.n {
		color: var(--ink3);
		font-weight: var(--w-regular);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding: var(--s-2) 0;
		border-bottom: 1px solid var(--ln);
	}
	.words {
		flex: 1;
		min-width: 0;
		display: grid;
		gap: var(--s-h);
		line-height: var(--lh-snug);
	}
	.title {
		overflow-wrap: anywhere;
	}
	.when,
	.quiet {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
