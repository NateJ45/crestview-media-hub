<script lang="ts">
	// One picture on the editor template: tap the picture to set its focal point (the part that
	// stays in view when a slot crops it), trim the edges, change the words and the photo
	// release, see where it is used, and put back an earlier version. A video shows its player
	// and its still (poster); the focal point is set on the still, and there is no trim. Save is the page's
	// action; Archive and History are in More. Archive, never delete.
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { toast } from '#lib/toast.svelte.js';
	import { Button, Card, Field, FieldGroup, StatusChip } from '#lib/components/ui/index.js';
	import ContentEditor from '#lib/components/content/ContentEditor.svelte';
	import FocalPicker from '#lib/components/content/FocalPicker.svelte';
	import HistoryTable from '#lib/components/content/HistoryTable.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import TrimFields from '#lib/components/content/TrimFields.svelte';
	import VideoEditor from '#lib/components/content/VideoEditor.svelte';
	import PicturePeople from '#lib/components/minors/PicturePeople.svelte';
	import { fmtAgo, fmtStamp } from '../../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const m = $derived(data.media);
	// Editable copies, reset whenever the saved picture changes.
	let alt = $state('');
	let caption = $state('');
	let credit = $state('');
	let release = $state(false);
	let releaseBy = $state('');
	let shootId = $state('');
	let fx = $state(0.5);
	let fy = $state(0.5);
	let trim = $state({ left: 0, top: 0, right: 0, bottom: 0 });
	$effect.pre(() => {
		alt = m.alt;
		caption = m.caption;
		credit = m.credit;
		release = m.releaseOnFile;
		releaseBy = m.releaseBy;
		shootId = m.shootId ?? '';
		fx = m.focalX;
		fy = m.focalY;
		const c = m.crop;
		trim = c
			? {
					left: Math.round(c.x * 100),
					top: Math.round(c.y * 100),
					right: Math.round((1 - c.x - c.w) * 100),
					bottom: Math.round((1 - c.y - c.h) * 100)
				}
			: { left: 0, top: 0, right: 0, bottom: 0 };
	});

	let busy = $state(false);
	// Save keeps the page's own "Saved" note; archive, bring back and restore confirm with a toast.
	// "Save and next": the next picture after this one still waiting for its details (from the
	// list pane's rows), so a bulk upload is one press per picture. Only after a good save.
	// With ?batch=today it stays inside what this person added today, and keeps the address.
	const batch = $derived(page.url.searchParams.get('batch') === 'today');
	const nextNeed = $derived.by(() => {
		const rows = (data.pane ?? []).filter(
			(r) => !batch || r.tags?.includes('batch') || r.key === m.id
		);
		const at = rows.findIndex((r) => r.key === m.id);
		const after = [...rows.slice(at + 1), ...rows.slice(0, Math.max(at, 0))];
		const hit = after.find((r) => r.key !== m.id && r.badge?.label === 'Needs details');
		return hit ? { ...hit, href: batch ? `${hit.href}?batch=today` : hit.href } : null;
	});
	const save = ({ submitter }: { submitter: HTMLElement | null }) => {
		busy = true;
		const go = submitter?.dataset.next ?? '';
		return async ({
			result,
			update
		}: {
			result: { type: string };
			update: (o?: { reset?: boolean }) => Promise<void>;
		}) => {
			await update({ reset: false });
			busy = false;
			if (go && result.type === 'success') await goto(go);
		};
	};
	const done = () => {
		busy = true;
		return async ({
			result,
			update
		}: {
			result: { type: string; data?: { saved?: string } };
			update: (o?: { reset?: boolean }) => Promise<void>;
		}) => {
			// The page's own values reset from the fresh data (see the effect above).
			await update({ reset: false });
			if (result.type === 'success' && result.data?.saved)
				toast.show({ message: result.data.saved, tone: 'ok' });
			busy = false;
		};
	};

	const archived = $derived(m.status === 'archived');
	const video = $derived(data.video);
	const noun = $derived(video ? 'video' : 'picture');
	// The page is named by what the picture shows; one without words says so.
	const name = $derived(
		(
			m.caption.trim() ||
			m.alt.trim() ||
			(video ? 'A video with no description yet' : 'A picture with no description yet')
		).replace(/\.$/, '')
	);
	// The one line under the title: can public pages use it, and who touched it last.
	const standing = $derived(
		archived
			? 'Archived.'
			: m.held && m.releaseOnFile
				? 'Held: public pages cannot use it yet.'
				: data.ready
					? 'Ready for public pages.'
					: m.releaseOnFile && m.releaseBy
						? 'Needs a description before a public page can use it.'
						: !m.alt.trim()
							? 'Needs a description and a release before a public page can use it.'
							: 'Needs a release before a public page can use it.'
	);
	const ACTION_WORDS: Record<string, string> = {
		create: 'Added',
		save: 'Changed',
		archive: 'Archived',
		unarchive: 'Brought back',
		restore: 'Restored an earlier version'
	};
	const history = $derived(
		data.revisions.map((r) => ({
			id: r.id,
			action: r.action,
			editedBy: r.editedBy,
			editedAt: r.editedAt,
			note: r.data.alt
		}))
	);
	const menu = $derived([
		{
			label: archived ? 'Bring it back' : `Archive this ${noun}`,
			onselect: () => (document.getElementById('archive-form') as HTMLFormElement).requestSubmit(),
			danger: !archived
		},
		{ label: 'History', href: '#history' }
	]);
</script>

{#snippet primary()}
	{#if nextNeed && !archived}
		<Button
			type="submit"
			form="pic-form"
			variant="secondary"
			disabled={busy}
			data-next={nextNeed.href}
		>
			Save and next<span class="visually-hidden"> picture that needs details</span>
		</Button>
	{/if}
	<Button type="submit" form="pic-form" disabled={busy || archived}>Save</Button>
{/snippet}

<ContentEditor
	title={name}
	back={{ href: batch ? '/admin/media?batch=today' : '/admin/media', label: 'The library' }}
	status="{standing} Last changed {fmtAgo(m.updatedAt).toLowerCase()} by {m.updatedBy}."
	{primary}
	{menu}
>
	<div class="stack">
		{#if batch}
			<Notice>
				Only what you added today.
				<a href="/admin/media">Show everything</a>
			</Notice>
		{/if}
		{#if form?.problem}<Notice bad>{form.problem}</Notice>{/if}
		{#if form?.saved}<Notice>{form.saved}</Notice>{/if}

		<div class="grid-2">
			<div class="stack">
				{#if video}
					<VideoEditor
						src={video.src}
						poster={video.poster}
						alt={m.alt}
						width={m.width}
						height={m.height}
						duration={m.duration}
						posterChoices={data.posterChoices}
						bind:fx
						bind:fy
						submit={done}
						disabled={busy || archived}
					/>
				{:else}
					<Card title="The picture">
						<div class="stack">
							<FocalPicker
								src={data.image.src}
								srcset={data.image.srcset}
								alt={m.alt}
								width={m.width}
								height={m.height}
								bind:fx
								bind:fy
								{trim}
							/>
							<TrimFields bind:trim form="pic-form" />
						</div>
					</Card>
				{/if}
				<Card title="Where it is used">
					<p>
						{data.usedOn.length
							? data.usedOn.join(', ')
							: archived
								? 'Nowhere: it is archived.'
								: 'Not on any page yet.'}
					</p>
				</Card>
			</div>

			<Card title="Details">
				<form
					id="pic-form"
					method="POST"
					action={batch ? '?/save&batch=today' : '?/save'}
					novalidate
					use:enhance={save}
				>
					<input type="hidden" name="updatedAt" value={m.updatedAt} />
					<input type="hidden" name="focalX" value={fx} />
					<input type="hidden" name="focalY" value={fy} />
					<FieldGroup label="What it shows">
						<Field
							id="m-alt"
							name="alt"
							label="Description"
							hint="For people who cannot see it. Say what is in it."
							bind:value={alt}
							maxlength={300}
						/>
						<Field
							id="m-caption"
							name="caption"
							label="Caption"
							optional
							bind:value={caption}
							maxlength={400}
						/>
						<Field
							id="m-credit"
							name="credit"
							label={video ? 'Filmed by' : 'Photo by'}
							optional
							bind:value={credit}
							maxlength={120}
						/>
					</FieldGroup>
					<FieldGroup
						label="Permission"
						hint="Public pages can only use a {noun} with a release on file."
					>
						<p>
							{#if archived}
								<StatusChip state="state-archived" />
							{:else if m.held && m.releaseOnFile}
								<StatusChip state="state-held" />
								A leader needs to settle a permission or change its words first.
							{:else if data.ready}
								<StatusChip state="state-release-on-file" />
								Approved by {m.releaseBy}{m.releaseAt ? ', ' + fmtStamp(m.releaseAt) : ''}.
							{:else if m.releaseOnFile && m.releaseBy}
								<StatusChip state="state-needs-details" />
								Released. It still needs a description.
							{:else}
								<StatusChip state="state-needs-release" />
								Tick below once it is on file.
							{/if}
						</p>
						<Field
							type="checkbox"
							id="m-release"
							name="release"
							label="A photo release is on file for everyone who can be recognised"
							bind:checked={release}
						/>
						{#if release}
							<Field
								id="m-by"
								name="releaseBy"
								label="Who approved it"
								hint="The person who checked the releases."
								bind:value={releaseBy}
								maxlength={80}
							/>
						{/if}
					</FieldGroup>
					{#if data.shootOptions.length || shootId}
						<FieldGroup label="Where it came from">
							<Field
								id="m-shoot"
								name="shootId"
								type="select"
								label="Shoot"
								optional
								hint="The shoot board counts it with that shoot."
								options={[
									{ value: '', label: 'Not from a shoot' },
									...data.shootOptions.map((s) => ({ value: s.id, label: s.label }))
								]}
								bind:value={shootId}
							/>
						</FieldGroup>
					{/if}
				</form>
			</Card>
		</div>

		{#if data.under18}
			<PicturePeople {noun} {...data.under18} submit={done} {busy} />
		{/if}

		<form
			id="archive-form"
			method="POST"
			action={archived ? '?/unarchive' : '?/archive'}
			use:enhance={done}
			hidden
		></form>

		<HistoryTable
			revisions={history}
			words={ACTION_WORDS}
			submit={done}
			{busy}
			restorable={(r) =>
				r.id !== history[0]?.id && r.action !== 'archive' && r.action !== 'unarchive'}
		/>
	</div>
</ContentEditor>
