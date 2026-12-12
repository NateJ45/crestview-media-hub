<script lang="ts">
	// One team news item on the editor template: title, who it is for, pin until a date, and
	// the words in the shared block editor (pictures and links included). Publish puts it on
	// My Sundays and Team news; "Save as a draft" and Archive are in More. Archive takes it
	// down without losing it; history can bring any version back.
	import { onMount, tick, untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Button, Card, Field, FormLayout } from '#lib/components/ui/index.js';
	import NewsCoverField from '#lib/components/content/NewsCoverField.svelte';
	import NewsCoverUpload from '#lib/components/content/NewsCoverUpload.svelte';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import { BlockBody, BlockEditor, SaveSheet, useUnsavedGuard } from '#lib/editor/index.js';
	import { barActions, docState } from '#lib/editor/doc-state.js';
	import { toast } from '#lib/toast.svelte.js';
	import { uploadWikiPicture } from '#lib/wiki/upload.js';
	import { WIKI_LIMITS } from '#lib/wiki/types.js';
	import { ANNOUNCEMENT_BLOCKS } from '#lib/announcements.js';
	import { fmtAgo, fmtStamp } from '../../format.js';
	import type { PageProps } from './$types';
	import { page } from '$app/state';
	import { backLink } from '#lib/back-link.js';
	import { newsPublishLabel } from '#lib/news-view.js';
	import { DRAFT_BACK_WORDS, clearDraft, loadDraft, saveDraft } from '#lib/form-draft.js';

	type Values = {
		title: string;
		body: string;
		audience: string;
		pinUntil: string;
		cover?: string;
		coverNoPeople?: boolean;
		minutes?: string;
		note: string;
	};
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
		pinUntil: data.doc.pinUntil,
		cover: data.doc.cover,
		coverNoPeople: data.doc.coverNoPeople,
		minutes: data.doc.minutes
	});
	let saved = $state(untrack(fromData));
	const start = untrack(() => (form as FormShape)?.values ?? { ...fromData(), note: '' });
	let title = $state(start.title);
	let body = $state(start.body);
	let audience = $state(start.audience);
	let pinUntil = $state(start.pinUntil);
	let cover = $state(start.cover ?? '');
	let coverNoPeople = $state(start.coverNoPeople ?? false);
	let minutes = $state(start.minutes ?? '');
	let coverAdding = $state(false);
	let note = $state('');
	let base = $state(untrack(() => data.doc.updatedAt));
	let tab = $state<'write' | 'preview'>('write');
	let mode = $state<'rich' | 'markdown'>('rich');
	let saveOpen = $state(false);
	let goLive = $state(false);
	// Ticked for a post that has never been sent; a sent post shows when instead (sent at most once).
	let sendIt = $state(untrack(() => !data.sent));
	let submitting = $state(false);

	const sizeOf = (a: string) => data.sizes[a as keyof typeof data.sizes] ?? 0;
	const reach = $derived(sizeOf(audience));
	const publishLabel = $derived(newsPublishLabel({ send: sendIt, sent: !!data.sent, reach }));
	const audienceOptions = $derived(
		data.audiences.map((a) => ({ value: a.value, label: `${a.label} (${sizeOf(a.value)})` }))
	);
	const archived = $derived(data.doc.status === 'archived');
	const dirty = $derived(
		title !== saved.title ||
			body !== saved.body ||
			audience !== saved.audience ||
			pinUntil !== saved.pinUntil ||
			cover !== saved.cover ||
			minutes !== saved.minutes ||
			(!!cover && coverNoPeople !== saved.coverNoPeople)
	);
	const guard = useUnsavedGuard(() => dirty);
	const links = $derived(
		data.guides.map((g) => ({ id: g.id, title: g.title, href: `/wiki/${g.slug}` }))
	);

	const dstate = $derived(
		docState({
			doc: { status: data.doc.status, hasChanges: data.doc.hasChanges },
			dirty,
			hasBuiltIn: false
		})
	);
	const acts = $derived(barActions(dstate.key, { canPublish: true, hasPreview: true }));
	const sendForm = (id: string) => (document.getElementById(id) as HTMLFormElement).requestSubmit();
	const savedLine = $derived(`Last edited by ${data.doc.updatedBy}, ${fmtAgo(data.doc.updatedAt)}`);
	const menu = $derived(
		archived
			? data.revisions.length
				? [{ label: 'History', href: '#history' }]
				: []
			: [
					...(data.revisions.length ? [{ label: 'History', href: '#history' }] : []),
					{ label: 'Archive', onselect: () => sendForm('archive-form'), danger: true }
				]
	);

	async function openSave(live: boolean) {
		goLive = live;
		// Nothing has been published yet, so there is no change to describe.
		if (!data.doc.published) {
			note = live ? 'First version' : 'Draft';
			await tick();
			sendForm('news-form');
			return;
		}
		saveOpen = true;
	}

	// Unsaved title and words are also kept on this device (form-draft.ts), so a sign-in that
	// runs out mid-item does not lose them. Only onto the version they were typed against.
	const draftName = untrack(() => `news:${page.params.slug}`);
	let drafting = $state(false);
	onMount(() => {
		const kept = loadDraft(page.data.draftOwner, draftName);
		if (kept?.base === data.doc.updatedAt) {
			title = kept.title ?? title;
			body = kept.body ?? body;
			toast.show({ message: DRAFT_BACK_WORDS, tone: 'info' });
		}
		drafting = true;
	});
	$effect(() => {
		if (!drafting) return;
		if (title === saved.title && body === saved.body) clearDraft(page.data.draftOwner, draftName);
		else saveDraft(page.data.draftOwner, draftName, { title, body, base });
	});

	const submit: SubmitFunction = ({ action, cancel }) => {
		// Archive and restore would drop or replace the typed words: wait until they are saved or undone.
		if (dirty && (action.search.startsWith('?/archive') || action.search.startsWith('?/restore'))) {
			cancel();
			toast.show({ message: 'Save or undo your changes first.', tone: 'info' });
			return;
		}
		submitting = true;
		return async ({ result, update }) => {
			submitting = false;
			if (result.type === 'success') {
				const d = result.data as
					{ updatedAt?: string; restored?: boolean; message?: string } | undefined;
				saveOpen = false;
				note = '';
				await invalidateAll();
				toast.show({ message: d?.message ?? 'Done.', tone: 'ok' });
				if (d?.restored) {
					title = data.doc.title;
					body = data.doc.body;
					audience = data.doc.audience;
					pinUntil = data.doc.pinUntil;
					cover = data.doc.cover;
					coverNoPeople = data.doc.coverNoPeople;
					minutes = data.doc.minutes;
				}
				saved = { title, body, audience, pinUntil, cover, coverNoPeople, minutes };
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

<ContentEditor
	measure="960px"
	title={saved.title || 'Team news'}
	back={backLink(page.url, { href: '/admin/news', label: 'All team news' }, 'Back to the news')}
	bar={{
		state: dstate,
		actions: acts,
		saved: dirty ? '' : savedLine,
		onSaveDraft: () => openSave(false),
		publishLabel,
		onPublish: () => (dirty ? openSave(true) : sendForm('pub-form')),
		preview: { onclick: () => (tab = 'preview') },
		archived: { label: 'Bring it back', onclick: () => sendForm('unarchive-form') },
		menu,
		busy: submitting
	}}
>
	{#if archived}
		<Notice>
			This is in the archive, so the team does not see it. Bring it back to edit it again.
		</Notice>
		{#if f?.message && !f.updatedAt}<Notice bad>{f.message}</Notice>{/if}
		<form id="unarchive-form" method="POST" action="?/unarchive" use:enhance={submit} hidden></form>
	{:else}
		{#if f?.message && !f.updatedAt && f.field !== 'note' && f.field !== 'body'}
			<Notice bad>{f.message}</Notice>
		{/if}
		<form id="news-form" method="POST" action="?/save" use:enhance={submit}>
			<input type="hidden" name="baseUpdatedAt" value={base} />
			<input type="hidden" name="body" value={body} />
			<input type="hidden" name="publish" value={goLive ? '1' : '0'} />

			<FormLayout
				wide
				lede="Write it the way you would say it at the Sunday huddle. Keep it short; add a picture or a link if it helps."
			>
				<Field
					label="Title"
					id="news-title"
					name="title"
					max={data.titleLimit}
					maxlength={data.titleLimit}
					bind:value={title}
					onkeydown={(e) => e.key === 'Enter' && e.preventDefault()}
					error={f?.field === 'title' ? f.message : null}
				/>
				<div class="form-row">
					<Field
						type="select"
						label="Who is it for?"
						id="news-audience"
						name="audience"
						bind:value={audience}
						options={audienceOptions}
						hint="{reach === 1
							? '1 person sees'
							: `${reach} people see`} this, plus leaders and editors."
						error={f?.field === 'audience' ? f.message : null}
					/>
					<div>
						<Field
							label="Keep it at the top until"
							id="news-pin"
							name="pinUntil"
							type="date"
							min={data.today}
							bind:value={pinUntil}
							error={f?.field === 'pinUntil' ? f.message : null}
							hint="Optional. Pinned news also goes in the Wednesday email."
						/>
						{#if pinUntil}
							<Button type="button" variant="quiet" onclick={() => (pinUntil = '')}>
								Do not pin
							</Button>
						{/if}
					</div>
				</div>

				<div>
					<Field
						label="Meeting minutes: date of the meeting"
						id="news-minutes"
						name="minutes"
						type="date"
						bind:value={minutes}
						error={f?.field === 'minutes' ? f.message : null}
						hint="Optional. Fills in the minutes banner with this date when there is no cover picture."
					/>
					{#if minutes}
						<Button type="button" variant="quiet" onclick={() => (minutes = '')}>
							Not meeting minutes
						</Button>
					{/if}
				</div>

				<NewsCoverField
					bind:cover
					bind:noPeople={coverNoPeople}
					choices={data.coverChoices}
					canUpload={data.canUpload}
					bind:adding={coverAdding}
					error={f?.field === 'cover' ? (f.message ?? null) : null}
				/>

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
				{#if f?.field === 'body'}<Notice bad>{f.message}</Notice>{/if}
				{#if !data.sent}
					<Field
						type="checkbox"
						label="Email and push this to the team"
						id="news-send"
						name="send"
						value="1"
						bind:checked={sendIt}
						hint="Emails the {reach === 1
							? '1 person'
							: `${reach} people`} this is for who have not turned team news emails off, and tells phones that allow it. It goes once: later edits never send again. Untick to keep it in the hub only."
					/>
				{/if}
			</FormLayout>

			<SaveSheet
				bind:open={saveOpen}
				bind:note
				{submitting}
				error={f?.field === 'note' ? f.message : null}
				id="news-note"
				kind="news"
				submitLabel={goLive ? publishLabel : 'Save the draft'}
			/>
		</form>
		{#if data.canUpload}<NewsCoverUpload bind:open={coverAdding} bind:cover />{/if}

		<form id="pub-form" method="POST" action="?/publish" use:enhance={submit} hidden>
			{#if sendIt && !data.sent}<input type="hidden" name="send" value="1" />{/if}
		</form>
		<form id="archive-form" method="POST" action="?/archive" use:enhance={submit} hidden></form>
	{/if}

	<!-- The cards under the form keep the form's measure, so nothing is wider than what is above it. -->
	<div class="head-col" style:--head-m="960px">
		{#if data.sent}
			<Card pad="lg" title="Sent to the team" figure={fmtStamp(data.sent.at)}>
				<p>
					Sent to the team on {fmtStamp(data.sent.at)}. Later edits and republishing never send it
					again.
				</p>
				<p>
					{#if data.sent.done}
						Sent to {data.sent.emailed}
						{data.sent.emailed === 1 ? 'person' : 'people'} by email.
					{:else}
						Sending to {data.sent.recipients}
						{data.sent.recipients === 1 ? 'person' : 'people'}.
					{/if}
				</p>
			</Card>
		{:else if !archived && data.doc.published}
			<Card pad="lg" title="Not sent to the team yet">
				<p>
					This is live in the hub, but the team has not been emailed or told on their phones about
					it. You can do that once.
				</p>
				<form method="POST" action="?/send" use:enhance={submit}>
					<Button type="submit" variant="secondary">Send to the team</Button>
				</form>
			</Card>
		{/if}
		{#if !archived && data.live && data.doc.published}
			<Card pad="lg" title="As the team sees it now" figure={fmtStamp(data.doc.published.at)}>
				<BlockBody doc={data.live} interactive={false} />
			</Card>
		{/if}
		<HistoryTable
			revisions={data.revisions}
			words={actionWords}
			{submit}
			busy={submitting}
			restorable={(r) => !archived && r.action !== 'archive' && r.action !== 'unarchive'}
		/>
	</div>
</ContentEditor>
