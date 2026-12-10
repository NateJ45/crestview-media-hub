<script lang="ts">
	// The month look-back (docs/REFERENCE.md "Social desk", DESIGN.md "Social desk"): for the poster
	// (social.manage) only. They type the month's average views per day and the best posts by
	// hand from Meta's own insights. Views are the main number (no likes field anywhere), the
	// chart gives a number and a word beside every bar and has a text version, and nothing is red:
	// a quiet month is just a quiet month. "Worth reposting" puts a post's TITLE on the week
	// board's planner panel (never its numbers). Nothing leaves the hub and nothing is deleted.
	import { keepQuery } from '#lib/keep-query.js';
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import Notice from '#lib/components/content/Notice.svelte';
	import SocialTabs from '#lib/components/social/SocialTabs.svelte';
	import {
		Badge,
		BarChart,
		Button,
		Card,
		EmptyState,
		Field,
		Hidden,
		ListRow,
		Menu,
		PageHeader,
		Sheet
	} from '#lib/components/ui/index.js';
	import { PLATFORMS } from '#lib/social.js';
	import type { ActionData, PageData } from '../../../routes/(team)/my/social/look-back/$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	type Post = (typeof data.highlights)[number];

	const message = $derived(form && 'message' in form ? form.message : null);
	const sheetMessage = $derived(form && 'sheetMessage' in form ? form.sheetMessage : null);
	const saved = $derived(form && 'saved' in form ? form.saved : null);

	let perDay = $state('');
	let monthNote = $state('');
	// Reset the month form whenever the month on screen (or its saved numbers) changes.
	$effect(() => {
		perDay = data.viewsPerDay === null ? '' : String(data.viewsPerDay);
		monthNote = data.note;
	});

	let sheet = $state(false);
	let editing = $state<Post | null>(null);
	let title = $state('');
	let platform = $state('both');
	let postedOn = $state('');
	let views = $state('');
	let note = $state('');
	let repost = $state(false);
	let busy = $state(false);

	function open(p: Post | null) {
		editing = p;
		title = p?.title ?? '';
		platform = p?.platform ?? 'both';
		postedOn = p?.postedOn ?? '';
		views = p ? String(p.views) : '';
		note = p?.note ?? '';
		repost = p?.repost ?? false;
		sheet = true;
	}
	const fmt = (n: number) => n.toLocaleString('en-US');
	// One Edit button per row; the rest in its More menu and on right-click (DESIGN.md "Admin,
	// edit and settings pages", template 3). Each item presses the row's own hidden form.
	const send = (id: string) =>
		(document.getElementById(id) as HTMLFormElement | null)?.requestSubmit();
	const moreItems = (p: Post) => [
		{
			label: p.repost ? 'Not for reposting' : 'Worth reposting',
			onselect: () => send(`lb-repost-${p.id}`)
		},
		{ label: 'Take off the list', danger: true, onselect: () => send(`lb-off-${p.id}`) }
	];
	const rowMenu = (p: Post) => ({
		label: p.title,
		groups: [[{ label: 'Edit', icon: 'edit' as const, onselect: () => open(p) }], moreItems(p)]
	});
</script>

<svelte:head><title>Look-back · Social · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap">
	<PageHeader
		title="Look-back"
		lede="A look at the month: views per day and the posts that did best, typed in from Meta's own insights."
		status={data.isLast ? `Last month, ${data.monthWords}` : data.monthWords}
	/>

	<SocialTabs current="/my/social/look-back" canManage />

	<nav class="months" aria-label="Months">
		<Button
			href="/my/social/look-back?month={data.prev}"
			variant="secondary"
			size="sm"
			icon="arrow-left"
		>
			Month before
		</Button>
		{#if !data.isLast}
			<Button href="/my/social/look-back" variant="quiet" size="sm">Last month</Button>
		{/if}
		<Button
			href="/my/social/look-back?month={data.next}"
			variant="secondary"
			size="sm"
			iconEnd="arrow-right"
		>
			Month after
		</Button>
	</nav>

	{#if saved === 'month'}<Notice>Saved the numbers for {data.monthWords}.</Notice>{/if}
	{#if message}<Notice bad>{message}</Notice>{/if}

	<div class="cols">
		<Card title="Views per day" titleId="lb-views" sem="social-lookback">
			<p class="trend">{data.trend}</p>
			<BarChart
				data={data.bars.data}
				current={data.bars.current}
				caption="Average views per day, last six months"
				unit={['view a day', 'views a day']}
				color="var(--a-pink)"
				solid
				height={160}
				empty={data.sentence}
			/>
			<p class="sentence">{data.sentence}</p>

			<form
				method="POST"
				action={keepQuery(page.url, 'month')}
				class="stack"
				use:enhance={() => {
					busy = true;
					return async ({ update }) => {
						await update({ reset: false });
						busy = false;
					};
				}}
			>
				<Hidden fields={{ month: data.month }} />
				<Field
					label="Average views per day, {data.monthWords}"
					id="lb-perday"
					name="viewsPerDay"
					inputmode="numeric"
					bind:value={perDay}
					hint="From Meta's insights. Leave it empty if you do not have it yet."
				/>
				<Field
					label="A note about the month (optional)"
					id="lb-note"
					name="note"
					type="textarea"
					bind:value={monthNote}
					max={300}
				/>
				<div class="save"><Button type="submit" {busy} icon="check">Save the month</Button></div>
			</form>
		</Card>

		<div class="stack">
			<Card
				title="Best posts of the month"
				titleId="lb-best"
				sem="social-lookback"
				pad="flush"
				figure={data.highlights.length ? String(data.highlights.length) : undefined}
			>
				{#snippet action()}
					<Button size="sm" icon="plus" variant="secondary" onclick={() => open(null)}>
						Add a post
					</Button>
				{/snippet}
				{#if data.highlights.length}
					<ul class="ui-list" aria-labelledby="lb-best">
						{#each data.highlights as p (p.id)}
							<ListRow
								title={p.title}
								facts={[`${fmt(p.views)} views`, p.where, p.day, p.note]}
								menu={() => rowMenu(p)}
							>
								{#snippet trailing()}
									{#if p.repost}<Badge tone="ok">Worth reposting</Badge>{/if}
									<Button size="sm" variant="secondary" icon="edit" onclick={() => open(p)}>
										Edit<span class="visually-hidden"> {p.title}</span>
									</Button>
									<Menu icon="more" label="More for {p.title}" items={moreItems(p)} />
									<form
										id="lb-repost-{p.id}"
										method="POST"
										action={keepQuery(page.url, 'repost')}
										use:enhance
										hidden
									>
										<Hidden fields={{ id: p.id, repost: p.repost ? 'off' : 'on' }} />
									</form>
									<form
										id="lb-off-{p.id}"
										method="POST"
										action={keepQuery(page.url, 'archive')}
										use:enhance
										hidden
									>
										<Hidden fields={{ id: p.id }} />
									</form>
								{/snippet}
							</ListRow>
						{/each}
					</ul>
				{:else}
					<EmptyState compact title="No posts added for {data.monthWords}" icon="megaphone">
						Add the two or three that did best. Views are what to look at.
					</EmptyState>
				{/if}
			</Card>

			<Card title="Reading the numbers" sem="social-lookback" tone="tint">
				<ul class="hints">
					{#each data.hints as h (h)}
						<li>{h}</li>
					{/each}
				</ul>
			</Card>
		</div>
	</div>
</div>

<Sheet bind:open={sheet} title={editing ? 'Edit this post' : 'Add a post'}>
	<form
		method="POST"
		action={keepQuery(page.url, editing ? 'save' : 'add')}
		class="stack"
		use:enhance={() => {
			busy = true;
			return async ({ result, update }) => {
				await update({ reset: false });
				busy = false;
				if (result.type === 'success') sheet = false;
			};
		}}
	>
		<Hidden fields={editing ? { id: editing.id } : { month: data.month }} />
		{#if sheetMessage}<Notice bad>{sheetMessage}</Notice>{/if}
		<Field
			label="What was it?"
			id="lb-title"
			name="title"
			bind:value={title}
			max={120}
			hint="A few words so you can find it again."
		/>
		<Field
			label="Where"
			id="lb-platform"
			name="platform"
			type="select"
			bind:value={platform}
			options={PLATFORMS.map((p) => ({ value: p.key, label: p.label }))}
		/>
		<Field
			label="Day it went out (optional)"
			id="lb-posted"
			name="postedOn"
			type="date"
			bind:value={postedOn}
		/>
		<Field
			label="Views"
			id="lb-vw"
			name="views"
			inputmode="numeric"
			bind:value={views}
			hint="The number Meta shows under views."
		/>
		<Field
			label="A note (optional)"
			id="lb-pnote"
			name="note"
			type="textarea"
			bind:value={note}
			max={300}
		/>
		<Field
			label="Worth reposting"
			id="lb-repost"
			name="repost"
			type="checkbox"
			bind:checked={repost}
		/>
		<Button type="submit" {busy} icon="check" full>{editing ? 'Save' : 'Add to the month'}</Button>
	</form>
</Sheet>

<style>
	.months {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-bottom: var(--s-3);
	}
	.cols {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 26rem), 1fr));
		gap: var(--gutter, var(--s-4));
		align-items: start;
		margin-top: var(--s-3);
	}
	.trend {
		margin: 0 0 var(--s-3);
		font-weight: var(--w-semi);
	}
	.sentence {
		margin: var(--s-3) 0 var(--s-4);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* One submit at its own width, as in every other card form. */
	.save {
		justify-self: start;
	}
	.hints {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding-left: var(--s-5);
		color: var(--ink2);
	}
</style>
