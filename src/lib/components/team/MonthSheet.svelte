<script lang="ts">
	import { serviceName } from '#lib/catalog.js';
	import { Button, PageHeader } from '#lib/components/ui/index.js';
	import type { RotaDay } from '#lib/full-rota.js';
	import { servicePath } from '#lib/service-page.js';
	import { monthGrid, type Mark } from '#lib/home/my-home.js';
	import { longDate } from '#lib/team.js';

	let {
		month,
		days,
		base = '/my/schedule'
	}: {
		month: string;
		days: RotaDay[];
		/** The Many weeks address this month belongs to (`/my/schedule`). */
		base?: string;
	} = $props();

	const words = (iso: string, o: Intl.DateTimeFormatOptions) =>
		new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });
	const heading = $derived(words(`${month}-01`, { month: 'long', year: 'numeric' }));
	// The month first, as a grid: a day with a service links to its page; filled is a day you are on,
	// a dot under the number is a place still needed. Print is the list below (the grid stays on screen).
	const byDate = $derived(new Map(days.map((d) => [d.date, d])));
	const marked = $derived(
		new Map<string, Mark>(days.filter((d) => d.mine).map((d) => [d.date, 'on' as Mark]))
	);
	const grid = $derived(monthGrid(month, marked, ''));
	const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
	const first = (name: string) => name.trim().split(/\s+/)[0];
</script>

<PageHeader title={heading} back={{ href: base, label: 'Services' }}>
	{#snippet actions()}
		<span class="screen-only">
			<Button type="button" variant="quiet" icon="print" onclick={() => window.print()}>
				Print or save as PDF
			</Button>
		</span>
	{/snippet}
</PageHeader>

<div class="screen-only cal">
	<table>
		<caption class="visually-hidden">{heading}</caption>
		<thead>
			<tr>
				{#each WEEK as w, i (i)}<th scope="col">{w}</th>{/each}
			</tr>
		</thead>
		<tbody>
			{#each grid as row, r (r)}
				<tr>
					{#each row as c, i (i)}
						{@const d = c.date ? byDate.get(c.date) : undefined}
						<td>
							{#if c.date && d}
								<a
									class="day has {c.mark ?? ''}"
									class:need={d.open > 0}
									href={servicePath(c.date)}
								>
									{c.day}
									<span class="visually-hidden">
										, {longDate(c.date)}{c.mark ? ', you are on' : ''}{d.open
											? `, ${d.open} still needed`
											: ''}
									</span>
								</a>
							{:else if c.date}
								<span class="day">{c.day}</span>
							{/if}
						</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
	<p class="key">Filled: you are on. Dot: a place is still needed. Tap a date to open it.</p>
</div>

{#if !days.length}
	<p>Nothing is on the rota for this month yet.</p>
{:else}
	<div class="days">
		{#each days as day (day.id)}
			<section>
				<h2>
					<a class="dlink" href={servicePath(day.date)}>
						{words(day.date, { weekday: 'short', month: 'short', day: 'numeric' })}
					</a>
					{#if day.note}<span>{day.note}</span>{/if}
				</h2>
				<dl>
					{#each day.jobs.filter((j) => j.name && j.name !== '—') as j (j.key)}
						<div>
							<dt>
								{j.service && !day.special ? `${serviceName(j.service, day.date)} ${j.job}` : j.job}
							</dt>
							<dd>{first(j.name)}</dd>
						</div>
					{/each}
				</dl>
			</section>
		{/each}
	</div>
{/if}

<style>
	.cal {
		margin-block: var(--s-3);
		padding: var(--s-3) var(--s-2);
		max-width: 32rem; /* raw-ok: a month grid keeps a reading width */
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: var(--ring);
	}
	table {
		width: 100%;
		border-collapse: collapse;
		table-layout: fixed;
	}
	th {
		font-size: var(--t-xs);
		font-weight: var(--w-regular);
		color: var(--ink2);
		padding-bottom: var(--s-2);
	}
	td {
		text-align: center;
		padding: var(--s-h) 0;
	}
	.day {
		position: relative;
		display: inline-grid;
		place-items: center;
		width: var(--s-8);
		height: var(--s-8);
		border-radius: var(--r-pill);
		font-size: var(--t-sm);
		color: var(--ink3);
		text-decoration: none;
	}
	.day.has {
		color: var(--ink);
		font-weight: var(--w-semi);
		box-shadow: var(--ring);
	}
	.day.on {
		background: var(--btn);
		color: var(--btnink);
		box-shadow: none;
	}
	.day.need::after {
		content: '';
		position: absolute;
		bottom: var(--s-h);
		width: var(--s-1);
		height: var(--s-1);
		border-radius: var(--r-pill);
		background: var(--warn);
	}
	.day.has:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-2);
	}
	.key {
		margin: var(--s-2) var(--s-2) 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.days {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
		gap: var(--s-3);
	}
	section {
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		padding: var(--s-3);
		break-inside: avoid;
	}
	h2 {
		margin: 0 0 var(--s-2);
		font-size: var(--t-md);
	}
	.dlink {
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h);
		color: inherit;
		text-decoration: none;
	}
	.dlink:hover {
		text-decoration: underline;
	}
	h2 span {
		display: block;
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
	}
	dl,
	dd {
		margin: 0;
	}
	dl div {
		display: flex;
		justify-content: space-between;
		gap: var(--s-2);
		font-size: var(--t-sm);
	}
	@media print {
		.days {
			grid-template-columns: repeat(3, 1fr);
		}
		section {
			border-color: currentcolor;
		}
	}
</style>
