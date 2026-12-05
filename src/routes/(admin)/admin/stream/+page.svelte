<script lang="ts">
	// Stream report (docs/DESIGN.md "Stream report"): how the livestream did, as counts. A band
	// for the chosen Sunday, a trend of the busiest moment over the weeks, the rows (typed by a
	// leader or filled by a source) and a form to type a row. Counts and words only; nothing
	// here is public. The chart reads as a table to a screen reader and the sentence above it
	// says the same in words, so colour is never the only carrier.
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import {
		AreaChart,
		Button,
		Card,
		EmptyState,
		Field,
		FormLayout,
		KpiStrip,
		Segmented,
		Table
	} from '#lib/components/ui/index.js';
	import {
		PLATFORMS,
		PLATFORM_WORDS,
		streamSentence,
		trendWords,
		watchWords
	} from '#lib/stream.js';
	import { fmtDay } from '../format.js';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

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
			label: fmtDay(p.date),
			value: p.peak,
			long: `${fmtDay(p.date)}, the busiest moment`
		}))
	);
	const sayTrend = $derived(trendWords(data.trend));

	let busy = $state('');
	const submit = (kind: string) => () => {
		busy = kind;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			busy = '';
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
	$effect.pre(() => {
		if (!formDate) formDate = data.date || data.today;
	});

	const pickDay = (d: string) => goto(`?date=${d}`, { reset: false });
	const days = $derived([...new Set(data.rows.map((r) => r.date))].sort().reverse());
	const dayOptions = $derived(days.slice(0, 4).map((d) => ({ value: d, label: fmtDay(d) })));
	const sourceWords = (s: { platform: string; on: boolean }) =>
		`${s.platform}: ${s.on ? 'filling in numbers by itself' : 'off, type the numbers in'}`;
</script>

<AdminHeader status={data.date ? `Showing ${fmtDay(data.date)}.` : 'Nothing typed in yet.'} />

<div class="stack">
	{#if !data.rows.length}
		<Card sem="trend" title="How the stream did">
			<EmptyState title="No stream numbers yet" icon="chart" variant="card">
				Type in a Sunday below. The report builds up week by week from there.
			</EmptyState>
		</Card>
	{:else}
		{#if dayOptions.length > 1}
			<Segmented
				name="st-day"
				legend="Sunday"
				options={dayOptions}
				value={data.date}
				onchange={(v: string) => pickDay(v)}
			/>
		{/if}
		<KpiStrip label="The stream on {fmtDay(data.date)}" items={kpis} />
		<Card sem="trend" title="Busiest moment, week by week" figure="Most watching at once">
			{#if sayTrend}<p>{sayTrend}</p>{/if}
			<AreaChart
				data={points}
				caption="The most people watching at once on each Sunday, oldest first."
				max={peakMax}
				format={(v) => `${v} watching`}
				empty="The chart appears once two Sundays have numbers."
			/>
		</Card>
		<Card sem="trend" title="The rows" pad="flush">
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
						<tr>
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
									<form
										method="POST"
										action="?/archive&date={r.date}&service={encodeURIComponent(
											r.service
										)}&platform={r.platform}"
										use:enhance={submit('archive')}
									>
										<Button type="submit" variant="quiet" size="sm" busy={busy === 'archive'}>
											Take off
										</Button>
									</form>
								</td>
							{/if}
						</tr>
					{/each}
				</tbody>
			</Table>
			{#if streamSentence(day)}<p>{streamSentence(day)}</p>{/if}
		</Card>
		{#if data.health.length}
			<Card sem="live" title="From the booth">
				<ul>
					{#each data.health as h (h.at + h.line)}<li>{h.line}</li>{/each}
				</ul>
			</Card>
		{/if}
	{/if}

	{#if data.canEdit}
		<Card sem="trend" title="Type in a Sunday">
			<form method="POST" action="?/save" use:enhance={submit('save')}>
				<FormLayout>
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
					<Field
						label="Busiest moment"
						id="st-peak"
						name="peak"
						inputmode="numeric"
						optional
						bind:value={peak}
					/>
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
					<Field
						label="Average watch time"
						id="st-watch"
						name="watch"
						optional
						hint="Minutes (12 or 12.5) or minutes:seconds (12:30)."
						bind:value={watch}
					/>
					{#if form?.message}
						<p role="status" class:ok={form && 'ok' in form}>{form.message}</p>
					{/if}
					{#snippet actions()}
						<Button type="submit" busy={busy === 'save'} icon="check">Save</Button>
					{/snippet}
				</FormLayout>
			</form>
		</Card>
	{/if}

	<Card sem="trend" title="Where numbers come from" pad="md">
		<ul>
			{#each data.sources as s (s.platform)}<li>{sourceWords(s)}</li>{/each}
		</ul>
		<p>
			A number you type always stands: a source only fills what is empty and only raises the busiest
			moment. Counts only, nothing about who watched.
		</p>
	</Card>
</div>
