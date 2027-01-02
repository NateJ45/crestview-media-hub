<script lang="ts">
	// The coordinator's recap of one Sunday: the gathered facts on a board, then their own words,
	// the viewer number they type, and the choice to publish it as team news or keep it private.
	import { serviceName, jobName } from '#lib/catalog.js';
	import { enhance } from '$app/forms';
	import Icon from '../Icon.svelte';
	import ThanksButton from '../thanks/ThanksButton.svelte';
	import ThanksList from '../thanks/ThanksList.svelte';
	import {
		Badge,
		Button,
		Card,
		Chip,
		ChipRow,
		EmptyState,
		Field,
		ProgressBar
	} from '../ui/index.js';
	import BlockEditor from '#lib/editor/BlockEditor.svelte';
	import { fixedAudiences } from '#lib/announcements.js';
	import { checklistTotals, confirmedCount, firstName, type RecapData } from '#lib/recap.js';
	import { FAULT_STATE_WORDS } from '#lib/faults.js';
	import { streamLine } from '#lib/booth.js';
	import { longDate, shortDate } from '#lib/team.js';
	import { instantText, plural } from '#lib/format.js';
	import type { Thanks } from '#lib/thanks.js';

	let {
		days,
		date,
		recap,
		draft,
		thanks,
		streamNumbers = '',
		streamLink = false,
		message,
		ok
	}: {
		days: string[];
		date: string;
		recap: {
			data: RecapData;
			generatedAt: string;
			generatedBy: string;
			words: string;
			viewers: number | null;
			newsSlug: string;
			publishedAt: string;
		} | null;
		/** The starting words when none are saved. */
		draft: string;
		thanks: Thanks[];
		/** The day's stream numbers in words (counts only), '' when none. */
		streamNumbers?: string;
		/** Show the link to the stream report (stream.read). */
		streamLink?: boolean;
		message: string;
		ok: boolean;
	} = $props();

	let words = $state('');
	let viewers = $state('');
	let audience = $state('all');
	let busy = $state('');
	$effect.pre(() => {
		words = recap?.words || draft;
		viewers = recap?.viewers === null || !recap ? '' : String(recap.viewers);
	});

	const d = $derived(recap?.data);
	const lists = $derived(d ? checklistTotals(d.checklists) : null);
	const submit = (name: string) => () => {
		busy = name;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			busy = '';
		};
	};
</script>

<ChipRow label="Which Sunday">
	{#each days as day (day)}
		<Chip
			href="/admin/recap?date={day}"
			selected={day === date}
			icon="calendar"
			label={shortDate(day)}
		/>
	{/each}
</ChipRow>

{#if message}
	<p class={ok ? 'note-good' : 'note-bad'} role={ok ? 'status' : 'alert'}>{message}</p>
{/if}

{#if !date}
	<EmptyState title="No Sunday has been served yet" icon="calendar" />
{:else if !recap || !d}
	<EmptyState title="No recap for {longDate(date)} yet" icon="calendar">
		It is made on Monday morning, or now if you ask.
		{#snippet action()}
			<form method="POST" action="?/make&date={date}" use:enhance={submit('make')}>
				<input type="hidden" name="date" value={date} />
				<Button type="submit" busy={busy === 'make'} icon="plus">Make the recap</Button>
			</form>
		{/snippet}
	</EmptyState>
{:else}
	<div class="dash">
		<div class="s-6 m-12 dash-col">
			<Card
				tour="recap-served"
				title="Who served"
				sem="this-sunday"
				figure="{confirmedCount(d)} of {d.served.length} confirmed"
				pad="md"
			>
				<ul class="rows served">
					{#each d.served as p (p.person)}
						<li>
							<strong>{firstName(p.person)}</strong>
							<span>
								{p.jobs.map((j) => `${jobName(j.role)}, ${serviceName(j.service)}`).join('; ')}
							</span>
							{#if p.confirmed}<Badge tone="info">Confirmed</Badge>{:else}<Badge tone="neutral">
									No reply
								</Badge>{/if}
						</li>
					{/each}
				</ul>
			</Card>
		</div>

		<div class="s-3 m-6 dash-col">
			<Card title="Checklists" sem="checklists" pad="md">
				{#if lists?.total}
					<ProgressBar value={lists.done} max={lists.total} label="Checklist steps ticked" />
					<p class="muted">{lists.complete} of {plural(lists.lists, 'list')} complete.</p>
				{:else}
					<p class="muted">No checklists for that day's jobs.</p>
				{/if}
			</Card>
		</div>

		<div class="s-3 m-6 dash-col">
			<Card title="Faults raised" sem="faults" figure={d.faults.length} pad="md">
				{#if d.faults.length}
					<ul class="rows">
						{#each d.faults as f, i (i)}
							<li>
								<span>{f.what}</span>
								<Badge tone={f.state === 'fixed' ? 'info' : 'neutral'}>
									{FAULT_STATE_WORDS[f.state]}
								</Badge>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="muted">Nothing was reported.</p>
				{/if}
			</Card>
		</div>

		<div class="s-6 m-12 dash-col">
			<Card title="The service run" sem="systems" pad="md">
				{#if d.live}
					<p>{d.live.summary}</p>
					<ul class="rows">
						{#each d.live.timeline as t, i (i)}
							<li><strong>{t.at}</strong><span>{t.label}</span></li>
						{/each}
					</ul>
					{#each d.live.report as line, i (i)}<p class="muted">{line}</p>{/each}
					{#if d.nextTime.length}
						<h3>Next time</h3>
						<ul>
							{#each d.nextTime as n, i (i)}<li>{n}</li>{/each}
						</ul>
					{/if}
				{:else}
					<p class="muted">No live run was recorded for this Sunday.</p>
				{/if}
				{#if d.stream}<p>{streamLine(d.stream)}</p>{/if}
			</Card>
		</div>

		<div class="s-6 m-12 dash-col">
			<Card title="Thanks for this Sunday" sem="helped" figure={thanks.length} pad="md">
				<div class="gap">
					<ThanksButton
						team
						sunday={date}
						label="Thank the team"
						heading="Thanks for {shortDate(date)}"
						who="It goes to everyone who served that day."
					/>
				</div>
				{#if thanks.length}
					<ThanksList {thanks} canArchive compact />
				{:else}
					<p class="muted">None sent yet.</p>
				{/if}
			</Card>
		</div>

		<div class="s-8 m-12 dash-col">
			<Card tour="recap-words" title="Your words" sem="act-edit" pad="md">
				<form method="POST" action="?/save&date={date}" use:enhance={submit('save')} class="form">
					<input type="hidden" name="date" value={date} />
					<Field
						label="What to say about the day"
						id="recap-words"
						value={words}
						hint="Starts from the facts above, with first names only and no thanks. Change anything."
					>
						{#snippet children()}
							<BlockEditor
								small
								bind:value={words}
								name="words"
								blocks={['bold', 'italic', 'bullets', 'undo', 'redo']}
								label="What to say about the day"
								placeholder="Start writing. **Two stars** make bold, - starts a list."
								hint="Select some words, then press Bold or Italic. List starts a list."
							/>
						{/snippet}
					</Field>
					<div class="short">
						<Field
							label="Watching online"
							optional
							id="recap-viewers"
							name="viewers"
							inputmode="numeric"
							hint="A number you type in. The hub asks no outside service for it."
							bind:value={viewers}
						/>
					</div>
					{#if streamNumbers}<p class="stream-line">{streamNumbers}</p>{/if}
					{#if streamLink}
						<p class="stream-line">
							<a href="/admin/stream?date={date}">Stream report for this Sunday</a>
						</p>
					{/if}
					<div>
						<Button type="submit" busy={busy === 'save'} icon="check">Save, keep private</Button>
					</div>
				</form>
			</Card>
		</div>

		<div class="s-4 m-12 dash-col top">
			<Card tour="recap-share" title="Share it" sem="news" pad="md">
				{#if recap.newsSlug}
					<p>
						<Icon name="check" size={16} /> In Team news since {instantText(recap.publishedAt)}.
					</p>
					<p><a href="/admin/news/{recap.newsSlug}">Open the news item</a></p>
				{:else}
					<form
						method="POST"
						action="?/publish&date={date}"
						use:enhance={submit('publish')}
						class="form"
					>
						<input type="hidden" name="date" value={date} />
						<input type="hidden" name="words" value={words} />
						<input type="hidden" name="viewers" value={viewers} />
						<Field
							label="Who is it for?"
							id="recap-audience"
							name="audience"
							type="select"
							options={fixedAudiences()}
							bind:value={audience}
						/>
						<div>
							<Button type="submit" variant="secondary" busy={busy === 'publish'} icon="mail">
								Publish as team news
							</Button>
						</div>
						<p class="muted">Until you do, only leaders see these words.</p>
					</form>
				{/if}
				<form
					method="POST"
					action="?/make&date={date}"
					use:enhance={submit('make')}
					class="form last"
				>
					<input type="hidden" name="date" value={date} />
					<p class="muted">Facts gathered {instantText(recap.generatedAt)}.</p>
					<div>
						<Button type="submit" variant="quiet" busy={busy === 'make'} icon="resume">
							Gather the facts again
						</Button>
					</div>
				</form>
			</Card>
		</div>
	</div>
{/if}

<style>
	.stream-line {
		color: var(--ink2);
	}
	p {
		margin: 0 0 var(--s-2);
	}
	h3 {
		margin: var(--s-3) 0 var(--s-1);
		font-size: var(--t-md);
	}
	.muted {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.rows {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rows li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-3);
		min-height: var(--row-table);
		border-bottom: 1px solid var(--ln);
	}
	.rows li:last-child {
		border-bottom: 0;
	}
	.rows li strong {
		min-width: 6rem;
	}
	.rows li strong + span {
		flex: 1;
		color: var(--ink2);
	}
	.served li {
		display: grid;
		grid-template-columns: 6rem minmax(0, 1fr) auto;
	}
	@media (max-width: 479.98px) {
		.served li {
			grid-template-columns: minmax(0, 1fr) auto;
			grid-template-areas: 'name reply' 'jobs reply';
			padding: var(--s-1) 0;
		}
		.served li > :global(:first-child) {
			grid-area: name;
		}
		.served li > :global(:nth-child(2)) {
			grid-area: jobs;
			font-size: var(--t-sm);
		}
		.served li > :global(:last-child) {
			grid-area: reply;
		}
	}
	.form {
		display: grid;
		gap: var(--s-3);
	}
	.last {
		margin-top: var(--s-4);
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
	}
	.gap {
		margin-bottom: var(--s-3);
	}
	/* A number, not a sentence: the box is as wide as what goes in it. */
	.short {
		max-width: 20rem; /* raw-ok: a short number field */
	}
	/* The share card is as tall as its own words, and stays in view beside a long recap. */
	.top {
		align-self: start;
		position: sticky;
		top: var(--s-4);
	}
	a {
		color: var(--acc);
		font-weight: var(--w-semi);
	}
</style>
