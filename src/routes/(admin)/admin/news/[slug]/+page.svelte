<script lang="ts">
	// One team news item: title, who it is for, pin until a date, and the words in the shared
	// block editor (pictures and links included). Save keeps a draft; Publish puts it on My
	// Sundays and Team news. Archive takes it down without losing it; history can bring any
	// version back.
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Badge, Button, Card, Field } from '#lib/components/ui/index.js';
	import {
		BlockBody,
		BlockEditor,
		SaveSheet,
		autogrow,
		useUnsavedGuard
	} from '#lib/editor/index.js';
	import { uploadWikiPicture } from '#lib/wiki/upload.js';
	import { WIKI_LIMITS } from '#lib/wiki/types.js';
	import { ANNOUNCEMENT_BLOCKS } from '#lib/announcements.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtAgo, fmtDay, fmtStamp } from '../../format.js';
	import type { PageProps } from './$types';

	type Values = { title: string; body: string; audience: string; pinUntil: string; note: string };
	type FormShape = {
		message?: string;
		field?: string;
		stale?: boolean;
		updatedAt?: string;
		restored?: boolean;
		values?: Values;
	} | null;

	let { data, form }: PageProps = $props();
	const f = $derived(form as FormShape);

	const fromData = () => ({
		title: data.doc.title,
		body: data.doc.body,
		audience: data.doc.audience as string,
		pinUntil: data.doc.pinUntil
	});
	let saved = $state(untrack(fromData));
	const start = untrack(() => (form as FormShape)?.values ?? { ...fromData(), note: '' });
	let title = $state(start.title);
	let body = $state(start.body);
	let audience = $state(start.audience);
	let pinUntil = $state(start.pinUntil);
	let note = $state('');
	let base = $state(untrack(() => data.doc.updatedAt));
	let tab = $state<'write' | 'preview'>('write');
	let mode = $state<'rich' | 'markdown'>('rich');
	let saveOpen = $state(false);
	let goLive = $state(false);
	let submitting = $state(false);
	let historyOpen = $state(false);

	const archived = $derived(data.doc.status === 'archived');
	const dirty = $derived(
		title !== saved.title ||
			body !== saved.body ||
			audience !== saved.audience ||
			pinUntil !== saved.pinUntil
	);
	const guard = useUnsavedGuard(() => dirty);
	const links = $derived(
		data.guides.map((g) => ({ id: g.id, title: g.title, href: `/wiki/${g.slug}` }))
	);

	const status = $derived(
		archived
			? { label: 'Archived', tone: 'neutral' as const }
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
				if (d?.restored) {
					title = data.doc.title;
					body = data.doc.body;
					audience = data.doc.audience;
					pinUntil = data.doc.pinUntil;
				}
				saved = { title, body, audience, pinUntil };
				base = d?.updatedAt ?? data.doc.updatedAt;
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
		unarchive: 'Brought back from the archive'
	};
</script>

<svelte:window onbeforeunload={guard.onUnload} />

<AdminHeader
	title={saved.title || 'Team news'}
	lede="Write it the way you would say it at the Sunday huddle. Keep it short; add a picture or a link if it helps."
>
	{#snippet meta()}
		<Badge tone={status.tone}>{status.label}</Badge>
		<span class="adm-meta">
			Last edited by {data.doc.updatedBy},
			<time datetime={data.doc.updatedAt} title={fmtStamp(data.doc.updatedAt)}>
				{fmtAgo(data.doc.updatedAt)}
			</time>{#if data.doc.published}. Published by {data.doc.published.by}, {fmtAgo(
					data.doc.published.at
				)}{/if}.
		</span>
	{/snippet}
	{#snippet actions()}
		<Button href="/admin/news" variant="quiet">All team news</Button>
	{/snippet}
</AdminHeader>

{#if archived}
	<Card pad="lg" label="This item is archived">
		<form method="POST" action="?/unarchive" use:enhance={submit} class="pub">
			<p>This is in the archive, so the team does not see it. Bring it back to edit it again.</p>
			<Button type="submit" variant="secondary" disabled={submitting}>Bring it back</Button>
		</form>
		{#if f?.message}<p class="flash" role="status">{f.message}</p>{/if}
	</Card>
{:else}
	<form method="POST" action="?/save" use:enhance={submit} class="ed">
		<input type="hidden" name="baseUpdatedAt" value={base} />
		<input type="hidden" name="body" value={body} />
		<input type="hidden" name="publish" value={goLive ? '1' : '0'} />

		<Card pad="lg" label="About this news">
			<div class="details">
				<div class="field wide">
					<label for="news-title">Title</label>
					<textarea
						id="news-title"
						name="title"
						rows="1"
						maxlength="120"
						bind:value={title}
						use:autogrow
						onkeydown={(e) => e.key === 'Enter' && e.preventDefault()}
						aria-invalid={f?.field === 'title'}></textarea>
					{#if f?.field === 'title'}<p class="err">{f.message}</p>{/if}
				</div>
				<div class="field">
					<label for="news-audience">Who is it for?</label>
					<select id="news-audience" name="audience" bind:value={audience}>
						{#each data.audiences as a (a.value)}
							<option value={a.value}>{a.label}</option>
						{/each}
					</select>
					<p class="hint">Coordinators and editors always see everything.</p>
					{#if f?.field === 'audience'}<p class="err">{f.message}</p>{/if}
				</div>
				<div class="field">
					<Field
						label="Keep it at the top until"
						id="news-pin"
						name="pinUntil"
						type="date"
						min={data.today}
						bind:value={pinUntil}
						error={f?.field === 'pinUntil' ? f.message : null}
						hint="Leave it empty if it does not need to stay at the top. Pinned news also goes in the Wednesday email."
					/>
					{#if pinUntil}
						<Button type="button" variant="quiet" onclick={() => (pinUntil = '')}>
							Do not pin
						</Button>
					{/if}
				</div>
			</div>
		</Card>

		<BlockEditor
			bind:value={body}
			bind:tab
			bind:mode
			blocks={[...ANNOUNCEMENT_BLOCKS]}
			{links}
			upload={uploadWikiPicture}
			maxImageBytes={WIKI_LIMITS.assetBytes}
			previewTitle={title || 'Team news'}
		/>
		{#if f?.field === 'body'}<p class="err">{f.message}</p>{/if}

		{#if f?.message && f.field !== 'note' && f.field !== 'body'}
			<p class="flash" class:bad={!!f.field || f.stale} role="status">{f.message}</p>
		{/if}
		<div class="bar">
			{#if data.doc.status === 'published' && !dirty && !data.doc.hasChanges}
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
			id="news-note"
			submitLabel={goLive ? 'Publish' : 'Save the draft'}
		/>
	</form>

	{#if data.doc.hasChanges && !dirty}
		<form method="POST" action="?/publish" use:enhance={submit} class="pub">
			<p>The saved draft is not live yet.</p>
			<Button type="submit" variant="secondary" disabled={submitting}>
				Publish the saved draft
			</Button>
		</form>
	{/if}

	{#if data.live && data.doc.published}
		<Card pad="lg" title="As the team sees it now" figure={fmtStamp(data.doc.published.at)}>
			<div class="live"><BlockBody doc={data.live} interactive={false} /></div>
		</Card>
	{/if}

	<form method="POST" action="?/archive" use:enhance={submit} class="pub">
		<p class="adm-meta">
			Finished with it? Archive it to take it off My Sundays. It is kept, with its history.
		</p>
		<Button type="submit" variant="quiet" disabled={submitting}>Archive</Button>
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
						{#if !archived && r.action !== 'archive' && r.action !== 'unarchive'}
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
		align-items: flex-start;
	}
	.field > :global(*) {
		max-width: 100%;
	}
	.wide {
		grid-column: 1 / -1;
		align-items: stretch;
	}
	.field label {
		font-weight: 600;
	}
	.field select,
	.field textarea {
		min-height: var(--btn-h);
		padding: var(--s-3);
		border: 1px solid var(--ln2);
		border-radius: var(--r-md);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		max-width: 100%;
		width: 100%;
	}
	.field textarea {
		resize: none;
		font-size: var(--t-lg);
		font-weight: 600;
		line-height: 1.3;
	}
	.hint {
		margin: 0;
		color: var(--ink2);
	}
	.err {
		margin: 0;
		color: var(--badink);
		font-weight: 600;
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
	.live {
		max-width: 70ch;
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
