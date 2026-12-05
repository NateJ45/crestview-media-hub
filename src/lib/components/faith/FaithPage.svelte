<script lang="ts">
	// Today's reading in full. Everything here is public domain, picked by the date and the same for
	// everyone; Scripture is the NIV through API.Bible. Opt-ins are plain switches with no streak and
	// no count: nothing records that anyone read anything.
	import { enhance } from '$app/forms';
	import { Button, Card, PageHeader } from '#lib/components/ui/index.js';
	import Passages from '#lib/components/faith/Passages.svelte';
	import type { PageData } from '../../../routes/(team)/my/faith/$types';

	let { data }: { data: PageData } = $props();
	const f = $derived(data.faith);
	const switches = $derived([
		{
			key: 'mcheyne',
			on: f.prefs.mcheyne,
			name: 'M’Cheyne reading plan',
			text: 'Four chapters for each day, through the Bible in a year. Read what you can; there is no tally.'
		},
		{
			key: 'heidelberg',
			on: f.prefs.heidelberg,
			name: 'Heidelberg Catechism',
			text: 'The week’s Lord’s Day beside the Shorter Catechism.'
		},
		{
			key: 'office',
			on: f.prefs.office,
			name: 'Daily Office',
			text: 'Morning, Noonday, Evening or Compline Prayer offered for the time of day, never as a reminder.'
		}
	]);
</script>

<div class="page-wrap page-col">
	<PageHeader title="Today’s reading" lede={f.year.label} back={{ href: '/my', label: 'Home' }} />

	<div class="stack">
		{#if f.prayer}
			<Card
				sem="faith"
				title={f.prayer.from === 'collect' ? 'Prayer for the week' : 'Prayer for the crew'}
				pad="md"
			>
				<p class="read">{f.prayer.text}</p>
				<p class="src">
					{f.prayer.from === 'collect'
						? f.prayer.title
						: `${f.prayer.title}, from Matthew Henry’s A Method for Prayer`}
				</p>
			</Card>
		{/if}

		{#each [{ s: f.devotional.morning, n: 'Morning' }, { s: f.devotional.evening, n: 'Evening' }] as d (d.n)}
			{#if d.s}
				<Card sem="faith" title="{d.n} with Spurgeon" pad="md">
					{#if d.s.ref}<p class="src">{d.s.ref}</p>{/if}
					<p class="read">{d.s.text}</p>
					<p class="src">From Morning and Evening by C. H. Spurgeon.</p>
				</Card>
			{/if}
		{/each}

		{#if f.sunday}
			<div id="sunday">
				<Card sem="faith" title="This Sunday’s readings" pad="md">
					<Passages passages={f.sunday.passages} read />
				</Card>
			</div>
		{/if}
		{#if f.plan}
			<Card sem="faith" title="Reading together, M’Cheyne’s plan" pad="md">
				<Passages passages={f.plan} read />
			</Card>
		{/if}

		{#if f.catechism}
			<Card sem="faith" title="Shorter Catechism, question {f.catechism.n}" pad="md">
				<p class="q">{f.catechism.q}</p>
				<p class="read">{f.catechism.a}</p>
				{#if f.catechism.proofs.length}
					<h3 class="sub">Where it comes from</h3>
					<Passages passages={f.catechism.proofs} />
				{/if}
				<p class="src">The Westminster Shorter Catechism.</p>
			</Card>
		{/if}

		{#if f.heidelberg}
			<Card sem="faith" title="Heidelberg Catechism, Lord’s Day {f.heidelberg.day}" pad="md">
				{#if f.heidelberg.title}<p class="src">{f.heidelberg.title}</p>{/if}
				{#each f.heidelberg.qa as item (item.n)}
					<p class="q">Question {item.n}. {item.q}</p>
					<p class="read">{item.a}</p>
				{/each}
				<p class="src">Philip Schaff’s translation.</p>
			</Card>
		{/if}

		{#if f.creed}
			<Card sem="faith" title="Creed of the month, {f.creed.name}" pad="md">
				<p class="read creed">{f.creed.text}</p>
			</Card>
		{/if}

		<Card sem="faith" title="Your choices" pad="md">
			<ul class="switches">
				{#each switches as s (s.key)}
					<li>
						<div class="what">
							<h3>{s.name}</h3>
							<p>{s.text}</p>
						</div>
						<form
							method="POST"
							action="?/pref"
							use:enhance={() =>
								async ({ update }) =>
									update({ reset: false })}
						>
							<input type="hidden" name="key" value={s.key} />
							<input type="hidden" name="on" value={s.on ? '0' : '1'} />
							<Button type="submit" variant={s.on ? 'secondary' : 'primary'} size="sm">
								{s.on ? 'Turn off' : 'Turn on'}
							</Button>
						</form>
					</li>
				{/each}
			</ul>
			{#if f.office}
				<p class="foot"><a href="/my/office?office={f.office.id}">Pray {f.office.name} now</a></p>
			{/if}
		</Card>
	</div>
</div>

<style>
	.stack {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
		max-width: 44rem;
	}
	.read,
	.q,
	.src {
		margin: 0 0 var(--s-3);
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.read {
		color: var(--ink);
		font-size: var(--t-read);
		line-height: var(--lh-read);
		text-wrap: pretty;
		white-space: pre-line;
	}
	.q {
		color: var(--ink);
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		line-height: var(--lh-body);
	}
	.src {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.sub {
		margin: var(--s-3) 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.switches {
		display: grid;
		gap: var(--s-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.switches li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.what {
		flex: 1 1 16rem;
		min-width: 0;
	}
	h3 {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	.what p {
		margin: var(--s-1) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
	.foot {
		margin: var(--s-4) 0 0;
		font-size: var(--t-sm);
	}
	.foot a {
		color: var(--ink);
		font-weight: var(--w-semi);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
</style>
