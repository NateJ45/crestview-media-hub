<script lang="ts">
	import { serviceName } from '#lib/catalog.js';
	import { Button, PageHeader } from '#lib/components/ui/index.js';
	import type { RotaDay } from '#lib/full-rota.js';
	import { servicePath } from '#lib/service-page.js';

	let {
		month,
		days,
		base = '/my/schedule'
	}: {
		month: string;
		days: RotaDay[];
		/** The Many weeks address this month belongs to (`/my/schedule`, or the old `/my/rota`). */
		base?: string;
	} = $props();

	const words = (iso: string, o: Intl.DateTimeFormatOptions) =>
		new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });
	const heading = $derived(words(`${month}-01`, { month: 'long', year: 'numeric' }));
	const first = (name: string) => name.trim().split(/\s+/)[0];
</script>

<PageHeader
	title={heading}
	lede="Who is on, ready to print."
	back={{ href: base, label: 'Full rota' }}
/>
<div class="screen-only act">
	<Button type="button" icon="print" onclick={() => window.print()}>Print or save as PDF</Button>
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
							<dt>{j.service ? `${serviceName(j.service)} ${j.job}` : j.job}</dt>
							<dd>{first(j.name)}</dd>
						</div>
					{/each}
				</dl>
			</section>
		{/each}
	</div>
{/if}

<style>
	.act {
		margin-block: var(--s-3);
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
