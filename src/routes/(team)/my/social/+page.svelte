<script lang="ts">
	import { keepQuery } from '#lib/keep-query.js';
	import { linkGroup } from '#lib/components/ui/context-menu.svelte.js';
	// The social desk's week planner (docs/REFERENCE.md "Social desk"): one board per week, four columns,
	// Idea, Being made, Ready to post and Posted. A card moves by its Move menu (or a drag), so
	// nothing needs a drag (WCAG 2.2 2.5.7); under 720px one column shows at a time. Above it:
	// whether anything went out this week (yes or not yet, never red) and the week's mix beside
	// what a full week usually has, in words. "Add an idea" opens a sheet. Nothing here emails,
	// pushes or posts anything: the poster posts in Instagram and Facebook themselves.
	import { enhance } from '$app/forms';
	import { invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import {
		Button,
		EmptyState,
		Field,
		Hidden,
		Menu,
		PageHeader,
		Segmented,
		Sheet,
		StageBoard
	} from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import SermonPanel from '#lib/components/social/SermonPanel.svelte';
	import PostingRules from '#lib/components/social/PostingRules.svelte';
	import DayBoard from '#lib/components/social/DayBoard.svelte';
	import PostTile from '#lib/components/social/PostTile.svelte';
	import RepostPanel from '#lib/components/social/RepostPanel.svelte';
	import SocialTabs from '#lib/components/social/SocialTabs.svelte';
	import YouthWaiting from '#lib/components/social/YouthWaiting.svelte';
	import YouthWorry from '#lib/components/social/YouthWorry.svelte';
	import WeekGlance from '#lib/components/social/WeekGlance.svelte';
	import { editLinkFor } from '#lib/content-registry.js';
	import { emptyDayHint, nextEmptyDay } from '#lib/social-day.js';
	import { dayWords, moveCheck, postedLine, STATES, isState } from '#lib/social.js';
	import { youthMoveCheck } from '#lib/social-youth.js';
	import { postMove } from '#lib/stage-board-client.js';
	import type { Stage } from '#lib/stage-board.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	type Post = (typeof data.posts)[number];

	const youth = $derived(data.account === 'youth');
	// The youth account posts to Instagram and TikTok, so its Posted column says so.
	const stages: Stage[] = $derived(
		STATES.map((s) => ({
			id: s.key,
			label: s.label,
			hint: youth && s.key === 'posted' ? 'Out on Instagram or TikTok' : s.hint,
			sem: s.sem
		}))
	);
	const canMove = (c: Post, to: string) =>
		isState(c.stage) &&
		isState(to) &&
		(youth
			? youthMoveCheck(c.stage, to, {
					approve: data.canYouthApprove,
					safe: true,
					peopleChecked: c.peopleChecked,
					checklistDone: !c.checks || c.checks.done === c.checks.total
				})
			: moveCheck(c.stage, to, {
					manage: data.canManage,
					safe: true,
					clipOk: !c.clipWaiting
				})) === null;
	const save = async (c: Post, to: string) => {
		await postMove(keepQuery(page.url, 'move'), { id: c.id, stage: to });
		await invalidate('social:week');
	};

	const line = $derived(postedLine(data.posted));
	const countLine = $derived.by(() => {
		const n = data.posts.length;
		const out = data.posts.filter((p) => p.stage === 'posted').length;
		return n ? `${n} ${n === 1 ? 'post' : 'posts'} planned, ${out} out` : 'Nothing planned yet';
	});
	const isThisWeek = $derived(data.week === data.thisWeek);
	const editLists = $derived(editLinkFor('social', page.data.myRoles));
	const dayOptions = $derived([
		{ value: '', label: 'Any day' },
		...data.days.map((d) => ({ value: d, label: dayWords(d) }))
	]);

	let adding = $state(false);
	let title = $state('');
	let format = $state('clip');
	// "Add an idea" starts on the first day with nothing planned, and says why.
	const suggested = $derived(nextEmptyDay(data.days, data.posts, data.today));
	let pickedDay = $state<string | null>(null);
	const day = $derived(pickedDay ?? suggested);
	let view = $state('stage');
	let platform = $state('both');
	let busy = $state(false);
	const addMessage = $derived(form && 'addMessage' in form ? form.addMessage : null);
	const sermonMessage = $derived(form && 'sermonMessage' in form ? form.sermonMessage : null);
	const clipMessage = $derived(form && 'clipMessage' in form ? form.clipMessage : null);
</script>

<svelte:head><title>Social · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap">
	<PageHeader
		title={youth ? 'Youth social' : 'Social'}
		lede={youth
			? "Plan the week's posts for the youth Instagram and TikTok: make them, ask an adult approver to check them, and mark what went out."
			: "Plan the week's posts for Instagram and Facebook: make them, check them, and mark what went out."}
		status={countLine}
	>
		{#snippet actions()}
			{#if youth && data.youthLists}<YouthWorry lines={data.youthLists.worry} />{/if}
			{#if youth && (data.canYouthOversee || data.canYouthApprove)}
				<Menu
					label="More"
					items={[
						...(data.canYouthOversee
							? [
									{ label: 'OK to post list', href: '/my/social/ok-list' },
									{ label: 'Term review', href: '/my/social/term' }
								]
							: []),
						...(data.canYouthApprove
							? [{ label: 'Edit the youth lists', href: '/admin/content/social' }]
							: [])
					]}
				/>
			{/if}
			<Button icon="plus" onclick={() => (adding = true)} variant="primary">Add an idea</Button>
		{/snippet}
	</PageHeader>

	<SocialTabs
		current={youth ? '/my/social?account=youth' : '/my/social'}
		canManage={!youth && data.canManage}
	/>

	<WeekGlance
		prev={data.prev}
		next={data.next}
		{isThisWeek}
		weekWords={data.weekWords}
		{line}
		mix={youth ? [] : data.mix}
		account={data.account}
	>
		{#snippet end()}
			<Segmented
				name="social-view"
				legend="How to group the posts"
				options={[
					{ value: 'stage', label: 'By stage' },
					{ value: 'day', label: 'By day' }
				]}
				bind:value={view}
			/>
		{/snippet}
	</WeekGlance>

	{#if youth && data.canYouthApprove}
		<YouthWaiting items={data.waitingForCheck} />
	{/if}

	{#if form && 'message' in form && form.message}
		<Notice bad>{form.message}</Notice>
	{/if}

	{#if view === 'day'}
		<DayBoard
			days={data.days}
			posts={data.posts}
			{stages}
			{canMove}
			onmove={save}
			canManage={data.canManage}
		/>
	{:else}
		<StageBoard
			tour="social-board"
			fit
			label="Posts for {data.weekWords}"
			{stages}
			cards={data.posts}
			{canMove}
			cardLabel={(c: Post) => c.title}
			cardmenu={(c: Post) => [
				[
					{ label: 'Open', icon: 'arrow-right', href: `/my/social/${c.id}` },
					...linkGroup(`/my/social/${c.id}`)
				]
			]}
			onmove={save}
			empty="Nothing here yet"
		>
			{#snippet card(c: Post)}
				<PostTile post={c} canManage={data.canManage} />
			{/snippet}
			{#snippet nothingYet()}
				<EmptyState compact title="No posts planned yet" icon="megaphone">
					{#if youth}
						Add an idea for this week: a night recap, a poll, a question box.
					{:else}
						Add an idea for this week: a line from Sunday, a short clip, a few photos.
					{/if}
				</EmptyState>
			{/snippet}
		</StageBoard>
	{/if}

	{#if !youth}
		<!-- Under the board: the sermon's clip marks beside the week's quieter cards (2fr and 1fr
		     from 1280px, one after the other below). -->
		<div class="today-cols below" class:solo={!data.reposts.length && !data.policy.length}>
			<div class="stack">
				<SermonPanel
					week={data.week}
					sermon={data.sermon}
					clips={data.clips}
					canApprove={data.canApprove}
					canManage={data.canManage}
					{sermonMessage}
					{clipMessage}
				/>
			</div>
			{#if data.reposts.length || data.policy.length}
				<div class="stack side">
					{#if data.reposts.length}<RepostPanel ideas={data.reposts} week={data.week} />{/if}
					{#if data.policy.length}
						<PostingRules policy={data.policy} editLink={editLists} />
					{/if}
				</div>
			{/if}
		</div>
	{/if}
</div>

<Sheet bind:open={adding} title={youth ? 'Add a youth idea' : 'Add an idea'}>
	<form
		method="POST"
		action={keepQuery(page.url, 'add')}
		class="add stack"
		use:enhance={() => {
			busy = true;
			return async ({ result, update }) => {
				await update({ reset: false });
				busy = false;
				if (result.type === 'success') {
					title = '';
					pickedDay = null;
					adding = false;
				}
			};
		}}
	>
		<Hidden fields={{ week: data.week, account: data.account }} />
		{#if addMessage}<Notice bad>{addMessage}</Notice>{/if}
		<Field
			label="What is it?"
			id="social-title"
			name="title"
			bind:value={title}
			max={120}
			hint={youth
				? "A few words, like 'Youth night recap' or 'Poll: pizza or games'."
				: "A few words, like 'Sermon clip: the lost coin' or 'Youth picnic photos'."}
		/>
		<Field
			label="Kind of post"
			id="social-format"
			name="format"
			type="select"
			bind:value={format}
			options={data.formats.map((f) => ({ value: f.key, label: f.label }))}
			hint={data.formats.find((f) => f.key === format)?.hint}
		/>
		<Field
			label="Day"
			id="social-day"
			name="day"
			type="select"
			bind:value={() => day, (v) => (pickedDay = v)}
			options={dayOptions}
			hint={day && day === suggested ? emptyDayHint(day) : undefined}
		/>
		<Field
			label="Where it goes"
			id="social-platform"
			name="platform"
			type="select"
			bind:value={platform}
			options={data.platforms.map((p) => ({ value: p.key, label: p.label }))}
		/>
		<Button type="submit" {busy} icon="plus" full>Add to the board</Button>
	</form>
</Sheet>
