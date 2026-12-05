<script lang="ts">
	// Public pages as a shelf of cards (`PageCards`): each page's outline, where it stands
	// (published, draft changes, planned) and who changed it last, each opening its editor. "Copy today's words
	// in" is the page's action, shown while a page is missing or still holds older words.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Button } from '#lib/components/ui/index.js';
	import ContentList from '#lib/components/content/ContentList.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import PageCards, { type PageCard } from '#lib/components/content/pages/PageCards.svelte';
	import { fmtAgo } from '../format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let copying = $state(false);
	let flash = $state<{ text: string; bad: boolean } | null>(null);

	// The result is handled here rather than with update(): the button goes away once every
	// page is in, and it must never stay on "Copying them in...".
	const copyIn: SubmitFunction = () => {
		copying = true;
		flash = null;
		return async ({ result }) => {
			try {
				if (result.type === 'success' || result.type === 'failure') {
					const d = result.data as { message?: string } | undefined;
					flash = { text: d?.message ?? 'Done.', bad: result.type === 'failure' };
				} else if (result.type === 'error') {
					flash = { text: 'That did not work. Reload the page and try again.', bad: true };
				}
				await invalidateAll();
			} finally {
				copying = false;
			}
		};
	};

	const statusWords = {
		missing: { label: 'Built-in', tone: 'neutral' },
		draft: { label: 'Draft', tone: 'info' },
		published: { label: 'Published', tone: 'ok' },
		changes: { label: 'Changes not live', tone: 'warn' },
		archived: { label: 'Archived', tone: 'neutral' }
	} as const;
	type Row = (typeof data.pages)[number];
	const word = (p: Row) =>
		statusWords[p.status === 'published' && p.hasChanges ? 'changes' : p.status];
	/** One line a card: who changed it last, or that nobody has. */
	const line = (p: Row) =>
		p.status === 'missing'
			? 'Visitors see the words built into the hub. Nobody has edited it yet.'
			: p.editedBy && p.editedAt
				? `Last changed by ${p.editedBy}, ${fmtAgo(p.editedAt)}.`
				: '';
	const cards: PageCard[] = $derived(
		data.pages.map((p) => ({
			slug: p.slug,
			label: p.label,
			path: p.path,
			outline: p.outline,
			state: word(p),
			line: line(p),
			planned: p.scheduledWhen ? `Goes live ${p.scheduledWhen}` : null
		}))
	);
	const status = $derived(
		`${data.pages.length} public pages. Open one to change its words, pictures and order.${
			data.canSeed ? " Copying today's words in never overwrites a page a person has edited." : ''
		}${data.homeNeedsAdmin ? ' Only an admin can copy in the home page.' : ''}`
	);
</script>

<ContentList {status}>
	{#snippet primary()}
		{#if data.canSeed}
			<form method="POST" action="?/seed" use:enhance={copyIn}>
				<Button type="submit" variant="secondary" disabled={copying}>
					{copying ? 'Copying them in...' : "Copy today's words in"}
				</Button>
			</form>
		{/if}
	{/snippet}
	{#snippet before()}
		{#if flash}<Notice bad={flash.bad}>{flash.text}</Notice>{/if}
	{/snippet}
	{#snippet grid()}
		<PageCards pages={cards} tour="data-table" />
	{/snippet}
</ContentList>
