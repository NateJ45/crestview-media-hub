<script lang="ts">
	// One checklist in the shared block editor. The steps are the numbered list ("Steps" on
	// the toolbar); anything written inside a step (why, a picture, an "If this goes wrong"
	// box with a guide link) shows under that step on the volunteer's checklist. Save keeps a
	// draft; Publish makes it what volunteers see. Earlier versions can be brought back.
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Badge, Button, Card, Field } from '#lib/components/ui/index.js';
	import BlockEditor from '#lib/editor/BlockEditor.svelte';
	import SaveSheet from '#lib/editor/SaveSheet.svelte';
	import { useUnsavedGuard } from '#lib/editor/unsaved.svelte.js';
	import { uploadWikiPicture } from '#lib/wiki/upload.js';
	import { WIKI_LIMITS } from '#lib/wiki/types.js';
	import { CHECKLIST_BLOCKS, parseChecklist, stepsToMarkdown } from '#lib/checklists.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtAgo, fmtStamp } from '../../format.js';
	import type { PageProps } from './$types';

	type FormShape = {
		message?: string;
		field?: string;
		stale?: boolean;
		updatedAt?: string;
		restored?: boolean;
		values?: { body: string; minutes: string; guide: string; note: string };
	} | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);
	const name = $derived(`${data.slot.service} ${data.slot.role}`);

	const fromData = () => ({
		body: data.doc?.body ?? stepsToMarkdown(['']),
		minutes: data.doc?.minutes ? String(data.doc.minutes) : '',
		guide: data.doc?.guide ?? ''
	});
	let saved = $state(untrack(fromData));
	const start = untrack(() => (form as FormShape)?.values ?? { ...fromData(), note: '' });
	let body = $state(start.body);
	let minutes = $state(start.minutes);
	let guide = $state(start.guide);
	let note = $state('');
	let base = $state(untrack(() => data.doc?.updatedAt ?? ''));
	let tab = $state<'write' | 'preview'>('write');
	let mode = $state<'rich' | 'markdown'>('rich');
	let saveOpen = $state(false);
	let goLive = $state(false);
	let submitting = $state(false);
	let historyOpen = $state(false);

	const dirty = $derived(body !== saved.body || minutes !== saved.minutes || guide !== saved.guide);
	const guard = useUnsavedGuard(() => dirty);
	const parsed = $derived(parseChecklist(body));
	const links = $derived(
		data.guides.map((g) => ({ id: g.id, title: g.title, href: `/wiki/${g.slug}` }))
	);

	const status = $derived(
		!data.doc
			? { label: 'Not started', tone: 'neutral' as const }
			: data.doc.status === 'draft'
				? { label: 'Draft, not live yet', tone: 'neutral' as const }
				: data.doc.hasChanges
					? { label: 'Unpublished changes', tone: 'warn' as const }
					: { label: 'Live', tone: 'ok' as const }
	);

	function openSave(live: boolean) {
		goLive = live;
		saveOpen = true;
	}

	const submit: SubmitFunction = () => {
		submitting = true;
		return async ({ result, update }) => {
			submitting = false;
			if (result.type === 'success') {
				const d = result.data as { updatedAt?: string; restored?: boolean } | undefined;
				saveOpen = false;
				note = '';
				await invalidateAll();
				// A restore replaces the text; a save keeps what is on screen.
				if (d?.restored) {
					body = data.doc?.body ?? body;
					minutes = data.doc?.minutes ? String(data.doc.minutes) : '';
					guide = data.doc?.guide ?? '';
				}
				saved = { body, minutes, guide };
				base = d?.updatedAt ?? data.doc?.updatedAt ?? base;
				await update({ reset: false, invalidateAll: false });
			} else {
				await update({ reset: false });
			}
		};
	};

	const actionWords: Record<string, string> = {
		create: 'Started',
		save: 'Saved',
		publish: 'Published',
		restore: 'Brought back an older version',
		archive: 'Archived',
		unarchive: 'Brought back'
	};
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<AdminHeader
	title="{name} checklist"
	lede="The numbered steps are what volunteers tick. Write anything extra inside a step: why it matters, a picture, or what to do if it goes wrong."
>
	{#snippet meta()}
		<Badge tone={status.tone}>{status.label}</Badge>
		{#if data.doc}
			<span class="adm-meta">
				Last edited by {data.doc.updatedBy},
				<time datetime={data.doc.updatedAt} title={fmtStamp(data.doc.updatedAt)}>
					{fmtAgo(data.doc.updatedAt)}
				</time>{#if data.doc.published}. Published by {data.doc.published.by}, {fmtAgo(
						data.doc.published.at
					)}{/if}.
			</span>
		{/if}
	{/snippet}
	{#snippet actions()}
		<Button href="/admin/checklists" variant="quiet">All checklists</Button>
	{/snippet}
</AdminHeader>

<form method="POST" action="?/save" use:enhance={submit} class="ed">
	<input type="hidden" name="baseUpdatedAt" value={base} />
	<input type="hidden" name="body" value={body} />
	<input type="hidden" name="publish" value={goLive ? '1' : '0'} />

	<Card pad="lg" label="Checklist details">
		<div class="details">
			<Field
				label="Arrive how many minutes before the service?"
				id="ck-minutes"
				name="minutes"
				inputmode="numeric"
				bind:value={minutes}
				error={f?.field === 'minutes' ? f.message : null}
				hint="Leave it empty if there is no set time."
			/>
			<div class="field">
				<label for="ck-guide">The guide this checklist goes with</label>
				<select id="ck-guide" name="guide" bind:value={guide}>
					<option value="">No guide</option>
					{#each data.guides as g (g.id)}
						<option value={g.slug}>{g.title}</option>
					{/each}
				</select>
				{#if f?.field === 'guide'}<p class="err">{f.message}</p>{/if}
			</div>
		</div>
	</Card>

	<BlockEditor
		bind:value={body}
		bind:tab
		bind:mode
		blocks={CHECKLIST_BLOCKS}
		{links}
		upload={uploadWikiPicture}
		maxImageBytes={WIKI_LIMITS.assetBytes}
		previewTitle="{name} checklist"
	/>

	<p class="count adm-meta" aria-live="polite">
		{parsed.steps.length} step{parsed.steps.length === 1 ? '' : 's'}{parsed.steps.some(
			(s) => !s.text
		)
			? '. A step with no words of its own cannot be ticked: start each step with a sentence.'
			: ''}
	</p>

	{#if f?.message}
		<p class="flash" class:bad={!!f.field || f.stale} role="status">{f.message}</p>
	{/if}
	<div class="bar">
		{#if data.doc?.status === 'published' && !dirty && !data.doc.hasChanges}
			<p class="adm-meta">Everything here is live. Change something to publish again.</p>
		{:else}
			<Button type="button" onclick={() => openSave(true)} disabled={submitting}>Publish</Button>
			<Button
				type="button"
				variant="secondary"
				onclick={() => openSave(false)}
				disabled={submitting}
			>
				Save as a draft
			</Button>
			{#if dirty}<span class="adm-meta">You have changes that are not saved.</span>{/if}
		{/if}
	</div>

	<SaveSheet
		bind:open={saveOpen}
		bind:note
		{submitting}
		error={f?.field === 'note' ? f.message : null}
		id="ck-note"
		submitLabel={goLive ? 'Publish' : 'Save the draft'}
	/>
</form>

{#if data.doc?.hasChanges && !dirty}
	<form method="POST" action="?/publish" use:enhance={submit} class="pub">
		<p>The saved draft is not live yet.</p>
		<Button type="submit" variant="secondary" disabled={submitting}>Publish the saved draft</Button>
	</form>
{/if}

{#if data.revisions.length}
	<Card
		pad="flush"
		title="History"
		figure="{data.revisions.length} change{data.revisions.length === 1 ? '' : 's'}"
	>
		{#snippet action()}
			<Button
				type="button"
				variant="quiet"
				onclick={() => (historyOpen = !historyOpen)}
				aria-expanded={historyOpen}
			>
				{historyOpen ? 'Hide' : 'Show'}
			</Button>
		{/snippet}
		{#if historyOpen}
			<ul class="hist">
				{#each data.revisions as r (r.id)}
					<li>
						<div>
							<strong>{actionWords[r.action] ?? r.action}</strong>
							by {r.editedBy},
							<time datetime={r.editedAt}>{fmtStamp(r.editedAt)}</time>
							{#if r.note}<p class="quiet">{r.note}</p>{/if}
						</div>
						{#if r.action !== 'archive' && r.action !== 'unarchive'}
							<form method="POST" action="?/restore" use:enhance={submit}>
								<input type="hidden" name="revision" value={r.id} />
								<Button type="submit" variant="quiet" disabled={submitting}>Bring this back</Button>
							</form>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</Card>
{/if}

<style>
	.ed {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
		margin-top: var(--s-4);
	}
	.details {
		display: grid;
		gap: var(--s-4);
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.field label {
		font-weight: 600;
	}
	.field select {
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border: 1px solid var(--ln2);
		border-radius: var(--r-md);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		max-width: 100%;
	}
	.err {
		margin: 0;
		color: var(--badink);
		font-weight: 600;
	}
	.count {
		margin: 0;
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.flash {
		margin: var(--s-4) 0 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-md);
		background: var(--okbg);
		color: var(--ok);
		font-weight: 600;
	}
	.flash.bad {
		background: var(--badbg);
		color: var(--badink);
	}
	.pub {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
		margin: var(--s-5) 0;
	}
	.pub p {
		margin: 0;
	}
	.hist {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.hist li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		padding: var(--s-4) var(--s-5);
		border-top: 1px solid var(--ln);
	}
	.hist p {
		margin: var(--s-1) 0 0;
	}
</style>
