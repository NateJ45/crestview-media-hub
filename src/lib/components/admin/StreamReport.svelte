<script lang="ts">
	// Stream report (docs/DESIGN.md "Stream report"): how the livestream did, as counts, on the
	// 12-column dashboard grid. A Sunday switch and the band of four figures across the top; the
	// trend of the busiest moment (8 columns) beside which sources are on (4); the day's rows
	// beside the booth's own timeline. "Type in a Sunday" is a right-hand Sheet opened by the
	// header's one button. Counts and words only; nothing here is public. The chart reads as a
	// table to a screen reader and the sentence above it says the same in words, so colour is
	// never the only carrier.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { menuAction, postAction } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';
	import { contextMenu } from '#lib/components/ui/context-menu.svelte.js';
	import { goto } from '$app/navigation';
	import {
		AreaChart,
		Button,
		Card,
		EmptyState,
		Field,
		FieldGroup,
		Hidden,
		FieldRow,
		KpiStrip,
		Sheet,
		Table
	} from '#lib/components/ui/index.js';
	import {
		PLATFORMS,
		PLATFORM_WORDS,
		streamSentence,
		trendWords,
		watchWords
	} from '#lib/stream.js';
	import Facts from './Facts.svelte';
	import { fmtDay } from '../../../routes/(admin)/admin/format.js';
	import type { PageProps } from '../../../routes/(admin)/admin/stream/$types.js';

	let {
		data,
		form,
		typing = $bindable(false)
	}: { data: PageProps['data']; form: PageProps['form']; typing?: boolean } = $props();

	const day = $derived(data.rows.filter((r) => r.date === data.date));
	const best = (pick: (r: (typeof day)[number]) => number | null) =>
		day.reduce<number | null>((m, r) => {
			const v = pick(r);
			return v === null ? m : Math.max(m ?? 0, v);
		}, null);
	const sum = (pick: (r: (typeof day)[number]) => number | null) =>
		day.some((r) => pick(r) !== null) ? day.reduce((n, r) => n + (pick(r) ?? 0), 0) : null;
	const kpis = $derived([
		{
			label: 'Busiest moment',
			value: best((r) => r.peak) ?? 0,
			hint: 'Most people watching at once',
			pending: best((r) => r.peak) === null
		},
		{
			label: 'Views after a day',
			value: sum((r) => r.views24h) ?? 0,
			hint: 'All services and platforms',
			pending: sum((r) => r.views24h) === null
		},
		{
			label: 'Views after a week',
			value: sum((r) => r.views7d) ?? 0,
			hint: 'Counts a week after the service',
			pending: sum((r) => r.views7d) === null
		},
		{
			label: 'Average watch',
			value: watchWords(best((r) => r.avgWatchSeconds)),
			hint: 'Only when the platform or a leader gives it',
			pending: best((r) => r.avgWatchSeconds) === null
		}
	]);

	const peakMax = $derived(Math.max(10, ...data.trend.map((p) => p.peak)));
	const points = $derived(
		data.trend.map((p) => ({
			label: new Date(`${p.date}T12:00:00Z`).toLocaleDateString('en-US', {
				month: 'short',
				day: 'numeric',
				timeZone: 'UTC'
			}),
			value: p.peak,
			long: `${fmtDay(p.date)}, the busiest moment`
		}))
	);
	const sayTrend = $derived(trendWords(data.trend));

	const pickDay = (d: string) => goto(`?date=${d}`, { reset: false });
	const days = $derived([...new Set(data.rows.map((r) => r.date))].sort().reverse());
	// Every Sunday that has numbers, newest first: a select, so a year of Sundays still fits.
	const dayOptions = $derived(
		days.map((d, i) => ({ value: d, label: i === 0 ? `${fmtDay(d)} (latest)` : fmtDay(d) }))
	);
	let dayValue = $state('');
	$effect.pre(() => {
		dayValue = data.date;
	});
	const sourceFacts = $derived(
		data.sources.map((s) => ({
			label: s.platform,
			value: s.on ? 'Fills in by itself' : 'Typed in by hand'
		}))
	);

	let busy = $state('');
	const submit = (kind: string) => () => {
		busy = kind;
		return async ({
			update,
			result
		}: {
			update: () => Promise<void>;
			result: { type: string };
		}) => {
			await update();
			busy = '';
			if (kind === 'save' && result.type === 'success') typing = false;
		};
	};

	// The form starts on the chosen Sunday, or the latest Sunday that has happened.
	let formDate = $state('');
	let platform = $state('youtube');
	let service = $state('');
	let peak = $state('');
	let v24 = $state('');
	let v7 = $state('');
	let watch = $state('');
	// Save wakes up once a number is typed.
	const typed = $derived(!!(peak || v24 || v7 || watch));
	$effect.pre(() => {
		if (!formDate) formDate = data.date || data.today;
	});

	// Correcting a row: the same sheet, with which stream it is held still and its numbers filled in.
	type Row = (typeof data.rows)[number];
	let editing = $state<Row | null>(null);
	const clockWords = (s: number | null) =>
		s === null ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
	function edit(r: Row) {
		editing = r;
		formDate = r.date;
		platform = r.platform;
		service = r.service;
		peak = String(r.peak ?? '');
		v24 = String(r.views24h ?? '');
		v7 = String(r.views7d ?? '');
		watch = clockWords(r.avgWatchSeconds);
		typing = true;
	}
	// Closing a correction empties the sheet, so the next "Type in a Sunday" starts clean.
	$effect(() => {
		if (typing || !editing) return;
		editing = null;
		peak = v24 = v7 = watch = service = '';
		platform = 'youtube';
	});

	const keyOf = (r: Row) =>
		`date=${r.date}&service=${encodeURIComponent(r.service)}&platform=${r.platform}`;
	/** Remove is one tap, so the toast offers the row back. */
	const offerBack = (r: Row) =>
		toast.show({
			message: `Removed ${r.service || 'Sunday'}, ${PLATFORM_WORDS[r.platform]}.`,
			undo: () => postAction(`?/restore&${keyOf(r)}`, {})
		});
	const removing =
		(r: Row): SubmitFunction =>
		() => {
			busy = 'archive';
			return async ({ result, update }) => {
				await update();
				busy = '';
				if (result.type === 'success') offerBack(r);
			};
		};
</script>

{#if !data.rows.length}
	<div class="dash">
		<Card sem="trend" title="How the stream did" class="s-12">
			<EmptyState title="No stream numbers yet" icon="chart" variant="card">
				Type in a Sunday and the report builds up week by week from there.
				{#snippet action()}
					{#if data.canEdit}
						<Button icon="plus" onclick={() => (typing = true)}>Type in a Sunday</Button>
					{/if}
				{/snippet}
			</EmptyState>
		</Card>
		{@render sources('s-12')}
	</div>
{:else}
	<div class="dash">
		<div class="s-12 top">
			{#if dayOptions.length > 1}
				<div class="pick">
					<Field
						label="Which Sunday"
						hideLabel
						id="st-day"
						type="select"
						options={dayOptions}
						bind:value={dayValue}
						onchange={() => pickDay(dayValue)}
					/>
				</div>
			{/if}
			<KpiStrip label="The stream on {fmtDay(data.date)}" items={kpis} />
		</div>
		<Card
			sem="trend"
			title="Busiest moment, week by week"
			figure="Most watching at once"
			class="s-8 m-12"
		>
			{#if sayTrend}<p class="say">{sayTrend}</p>{/if}
			<AreaChart
				data={points}
				height={220}
				caption="The most people watching at once on each Sunday, oldest first."
				max={peakMax}
				format={(v) => `${v} watching`}
				tick={(v) => String(v)}
				empty="The chart appears once two Sundays have numbers."
			/>
		</Card>
		{@render sources('s-4 m-12')}
		<Card
			sem="trend"
			title="Service by service"
			figure={fmtDay(data.date)}
			pad="flush"
			class={data.health.length ? 's-8 m-12' : 's-12'}
		>
			<Table caption="Stream numbers for {fmtDay(data.date)}" captionHidden stack>
				<thead>
					<tr>
						<th scope="col">Service</th>
						<th scope="col">Where</th>
						<th scope="col" class="num">Busiest</th>
						<th scope="col" class="num">After a day</th>
						<th scope="col" class="num">After a week</th>
						<th scope="col" class="num">Average watch</th>
						<th scope="col">From</th>
						{#if data.canEdit}<th scope="col"><span class="visually-hidden">Actions</span></th>{/if}
					</tr>
				</thead>
				<tbody>
					{#each day as r (`${r.service}|${r.platform}`)}
						<tr
							use:contextMenu={() =>
								data.canEdit
									? {
											label: `${r.service || 'Sunday'}, ${PLATFORM_WORDS[r.platform]}`,
											groups: [
												[
													{ label: 'Edit', icon: 'edit', onselect: () => edit(r) },
													{
														label: 'Remove',
														icon: 'archive',
														onselect: async () => {
															await menuAction(`?/archive&${keyOf(r)}`, {});
															offerBack(r);
														}
													}
												]
											]
										}
									: null}
						>
							<th scope="row" data-label="Service">{r.service || 'Sunday'}</th>
							<td data-label="Where">{PLATFORM_WORDS[r.platform]}</td>
							<td class="num" data-label="Busiest">{r.peak ?? 'Not yet'}</td>
							<td class="num" data-label="After a day">{r.views24h ?? 'Not yet'}</td>
							<td class="num" data-label="After a week">{r.views7d ?? 'Not yet'}</td>
							<td class="num" data-label="Average watch">
								{watchWords(r.avgWatchSeconds) || 'Not given'}
							</td>
							<td data-label="From">
								{r.source === 'manual' ? 'Typed in' : PLATFORM_WORDS[r.platform]}
							</td>
							{#if data.canEdit}
								<td>
									<Button type="button" variant="quiet" size="sm" onclick={() => edit(r)}>
										Edit
									</Button>
									<form method="POST" action="?/archive&{keyOf(r)}" use:enhance={removing(r)}>
										<Button type="submit" variant="quiet" size="sm" busy={busy === 'archive'}>
											Remove
										</Button>
									</form>
								</td>
							{/if}
						</tr>
					{/each}
				</tbody>
			</Table>
			{#if streamSentence(day)}<p class="say pad">{streamSentence(day)}</p>{/if}
		</Card>
		{#if data.health.length}
			<Card sem="live" title="From the booth" class="s-4 m-12">
				<ul class="plain">
					{#each data.health as h (h.at + h.line)}<li>{h.line}</li>{/each}
				</ul>
			</Card>
		{/if}
	</div>
{/if}

{#snippet sources(span: string)}
	<Card sem="trend" title="Where the numbers come from" class={span}>
		<p class="say">
			A number you type always stands: a source only fills what is empty and only raises the busiest
			moment. Counts only, nothing about who watched.
		</p>
		<Facts label="Where each platform's numbers come from" items={sourceFacts} />
	</Card>
{/snippet}

{#if data.canEdit}
	<Sheet
		bind:open={typing}
		title={editing ? 'Correct the numbers' : 'Type in a Sunday'}
		subtitle="Counts only. Saved in the hub, nobody is emailed."
		side="right"
		size="tall"
		dirty={typed}
		note={typed ? 'A number you type replaces the one there.' : 'Fill in at least one number.'}
	>
		<form id="st-form" method="POST" action="?/save" use:enhance={submit('save')}>
			{#if editing}
				<Hidden fields={{ date: formDate, platform, service }} />
				<p class="say">
					{fmtDay(editing.date)}, {editing.service || 'Sunday'}, {PLATFORM_WORDS[editing.platform]}
				</p>
			{:else}
				<FieldGroup label="Which stream">
					<Field
						label="Sunday"
						id="st-date"
						name="date"
						type="date"
						max={data.today}
						bind:value={formDate}
					/>
					<Field
						label="Where it streamed"
						id="st-platform"
						name="platform"
						type="select"
						options={PLATFORMS.map((p) => ({ value: p, label: PLATFORM_WORDS[p] }))}
						bind:value={platform}
					/>
					<Field
						label="Service"
						id="st-service"
						name="service"
						optional
						hint="Like 9:30 am. Leave empty for the whole Sunday."
						bind:value={service}
					/>
				</FieldGroup>
			{/if}
			<FieldGroup label="The numbers" hint="Leave a box empty when you do not have it yet.">
				<FieldRow>
					<Field
						label="Busiest moment"
						id="st-peak"
						name="peak"
						inputmode="numeric"
						optional
						bind:value={peak}
					/>
					<Field
						label="Average watch time"
						id="st-watch"
						name="watch"
						optional
						bind:value={watch}
					/>
				</FieldRow>
				<p class="say">
					Busiest moment is the most people watching at once. Watch time is minutes (12 or 12.5) or
					minutes:seconds (12:30).
				</p>
				<FieldRow>
					<Field
						label="Views after a day"
						id="st-24"
						name="views24h"
						inputmode="numeric"
						optional
						bind:value={v24}
					/>
					<Field
						label="Views after a week"
						id="st-7"
						name="views7d"
						inputmode="numeric"
						optional
						bind:value={v7}
					/>
				</FieldRow>
				{#if form?.message}
					<p role="status" class:ok={form && 'ok' in form}>{form.message}</p>
				{/if}
			</FieldGroup>
		</form>
		{#snippet footer()}
			<Button type="button" variant="secondary" onclick={() => (typing = false)}>Cancel</Button>
			<Button
				type="submit"
				form="st-form"
				disabled={!typed}
				busy={busy === 'save'}
				busyLabel="Saving"
				icon="check"
			>
				Save numbers
			</Button>
		{/snippet}
	</Sheet>
{/if}

<style>
	.top {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
	}
	.pick {
		width: min(100%, 16rem);
	}
	.say {
		margin: 0 0 var(--s-3);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.say.pad {
		margin: 0;
		padding: var(--s-3) var(--gutter);
	}
	.plain {
		list-style: none;
		margin: 0 0 var(--s-3);
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		font-size: var(--t-sm);
	}
	.ok {
		color: var(--ok);
	}
</style>
