<script lang="ts">
	// One post card (docs/REFERENCE.md "Social desk"). The page: what it is, the caption (with the hook
	// bank and caption formulas to start from, and the calm reminder never to name a child),
	// the next step and the pictures or clips it carries. The aside: where it stands, the one
	// button that moves it on, what still stops it from being posted (each item, why, and a
	// link for whoever can clear it), and the format's checklist. Nothing here posts anything.
	import { enhance } from '$app/forms';
	import { AutoGrid, Field, Hidden, PageAside, PageHeader } from '#lib/components/ui/index.js';
	import CaptionHelp from '#lib/components/social/CaptionHelp.svelte';
	import CaptionPrompts from '#lib/components/social/CaptionPrompts.svelte';
	import YouthStanding from '#lib/components/social/YouthStanding.svelte';
	import YouthPeople from '#lib/components/social/YouthPeople.svelte';
	import MediaPicker from '#lib/components/social/MediaPicker.svelte';
	import PostChecklist from '#lib/components/social/PostChecklist.svelte';
	import PostClip from '#lib/components/social/PostClip.svelte';
	import PostStanding from '#lib/components/social/PostStanding.svelte';
	import ShootAsk from '#lib/components/social/ShootAsk.svelte';
	import SaveBar from '#lib/components/social/SaveBar.svelte';
	import Notice from '#lib/components/content/Notice.svelte';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import { editLinkFor } from '#lib/content-registry.js';
	import { dayWords, formatDef, stateWords, type PostState } from '#lib/social.js';
	import { captionPrompts } from '#lib/social-youth.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const p = $derived(data.post);
	const youth = $derived(data.account === 'youth');

	// A quiet link to the editor of each list shown here, for whoever may change it: the main lists
	// with social.manage, the youth lists with social.youth.approve (one link per list).
	const listEdit = (key: string): string | null =>
		youth
			? can(page.data.myRoles, 'social.youth.approve')
				? `/admin/content/social/youth-${key}`
				: null
			: editLinkFor('social', page.data.myRoles)
				? `/admin/content/social/${key}`
				: null;
	const checkKey = $derived(youth ? 'check' : (formatDef(p.format).checklist ?? ''));

	// The edit form keeps its own copy, reset whenever the saved post changes.
	let title = $state('');
	let format = $state('');
	let day = $state('');
	let platform = $state('');
	let caption = $state('');
	let nextStep = $state('');
	let media = $state<string[]>([]);
	let seen = '';
	$effect.pre(() => {
		if (seen === p.updatedAt) return;
		seen = p.updatedAt;
		title = p.title;
		format = p.format;
		day = p.day;
		platform = p.platform;
		caption = p.caption;
		nextStep = p.nextStep;
		media = [...p.media];
	});
	const dirty = $derived(
		title !== p.title ||
			format !== p.format ||
			day !== p.day ||
			platform !== p.platform ||
			caption !== p.caption ||
			nextStep !== p.nextStep ||
			media.join() !== p.media.join()
	);

	let busy = $state(false);
	const run = () => {
		busy = true;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			busy = false;
		};
	};
	const message = $derived(form && 'message' in form ? form.message : null);
	const saved = $derived(form && 'saved' in form && form.saved && !dirty);
	const shootMessage = $derived(form && 'shootMessage' in form ? form.shootMessage : null);
	const useHook = (text: string) => {
		caption = caption.trim() ? `${text}\n\n${caption}` : text;
	};
</script>

<svelte:head><title>{p.title} · Social · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap">
	<div class="head-col by-aside" style:--head-m="46rem">
		<PageHeader
			title={p.title}
			back={{
				href: `/my/social?week=${p.week}${youth ? '&account=youth' : ''}`,
				label: `${youth ? 'Youth social' : 'Social'}, ${p.weekWords}`
			}}
			status="{stateWords(p.state as PostState)}{p.maker
				? p.mine
					? '. You are making it'
					: `. ${p.maker} is making it`
				: ''}"
			sem="social"
		/>
	</div>

	<PageAside label="Where this post stands" first measure="46rem">
		<form
			method="POST"
			action="?/save"
			class="edit stack"
			data-tour="social-post-form"
			use:enhance={run}
		>
			<Hidden fields={{ updatedAt: p.updatedAt }} />
			{#if message}<Notice bad>{message}</Notice>{/if}
			{#if saved}<Notice>Saved.</Notice>{/if}
			<Field label="What is it?" id="sp-title" name="title" bind:value={title} max={120} />
			<AutoGrid min="12rem">
				<Field
					label="Kind of post"
					id="sp-format"
					name="format"
					type="select"
					bind:value={format}
					options={data.formats.map((f) => ({ value: f.key, label: f.label }))}
				/>
				<Field
					label="Day"
					id="sp-day"
					name="day"
					type="select"
					bind:value={day}
					options={[
						{ value: '', label: 'Any day' },
						...data.days.map((d) => ({ value: d, label: dayWords(d) }))
					]}
				/>
				<Field
					label="Where it goes"
					id="sp-platform"
					name="platform"
					type="select"
					bind:value={platform}
					options={data.platforms.map((x) => ({ value: x.key, label: x.label }))}
				/>
			</AutoGrid>

			<Field
				label="Caption"
				id="sp-caption"
				name="caption"
				type="textarea"
				bind:value={caption}
				max={2200}
				optional
				hint={data.reminder}
			/>

			{#if youth}<CaptionPrompts lines={captionPrompts(caption)} />{/if}

			<CaptionHelp
				hooks={data.hooks}
				captions={data.captions}
				onuse={useHook}
				editHooks={listEdit('hooks')}
				editCaptions={youth ? null : listEdit('captions')}
			/>

			<Field
				label="Next step"
				id="sp-next"
				name="nextStep"
				bind:value={nextStep}
				max={200}
				optional
				hint="What you ask people to do: a link, a time to come, a word to comment."
			/>

			<MediaPicker bind:media choices={data.choices} picked={data.picked} />

			<SaveBar {busy} {dirty} />
		</form>

		{#snippet aside()}
			<div class="stack" data-tour="social-post-state">
				{#if youth && data.youthSafety}
					<YouthStanding
						post={p}
						safety={data.safety}
						youthSafety={data.youthSafety}
						canApprove={data.canYouthApprove}
						reasons={data.takedownReasons}
						noteMax={data.changeNoteMax}
						{dirty}
						{busy}
						{run}
					/>
					{#if data.okPeople}
						<YouthPeople people={data.okPeople} {busy} {run} />
					{/if}
				{:else}
					<PostStanding
						post={p}
						safety={data.safety}
						canManage={data.canManage}
						canLibrary={data.canLibrary}
						needsOk={!!data.clip && !data.clip.ok}
						{dirty}
						{busy}
						{run}
					/>
					{#each data.reviews as r (r.reviewId)}
						<Notice>
							Video review: <a href="/my/social/reviews/{r.reviewId}">{r.title}</a>. {r.words}.
						</Notice>
					{/each}
					{#if data.clip}
						<PostClip clip={data.clip} canApprove={data.canApprove} {busy} {run} />
					{/if}
					<ShootAsk
						shoot={data.shoot}
						draft={data.shootDraft}
						canManage={data.canManage}
						message={shootMessage}
					/>
				{/if}
				{#if data.steps.length}
					<PostChecklist
						steps={data.steps}
						ticks={p.ticks}
						edit={checkKey ? listEdit(checkKey) : null}
					/>
				{/if}
			</div>
		{/snippet}
	</PageAside>
</div>
