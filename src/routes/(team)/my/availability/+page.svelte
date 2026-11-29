<script lang="ts">
	// The availability picker: twelve Sundays as tiles filling the width; tap one to say you
	// can't. A day you already have a job on points to "I can't make it" instead. Saved through
	// the check-in (so it is read only while that is switched off), never kept in the hub.
	import { untrack } from 'svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { dateTile, longDate } from '#lib/team.js';
	import { Button, Card, Field, PageHeader } from '#lib/components/ui/index.js';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import ChoiceGroup from '../ChoiceGroup.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let picked = $state<string[]>([]);
	// Sent and waiting for the Sheet's copy to come back: shown as sent, never stored here.
	let waiting = $state<string[]>([]);
	let often = $state(untrack(() => data.defaults.often));
	let services = $state(untrack(() => data.defaults.services));
	let contact = $state(untrack(() => data.defaults.contact));
	let never = $state<string[]>(untrack(() => [...data.never]));
	let busy = $state(false);

	const toggle = (list: string[], v: string) =>
		list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
	const away = $derived(data.tiles.filter((t) => t.state === 'away').length);
	const status = $derived(
		picked.length
			? `${picked.length} marked "Can't do", not sent yet.`
			: away
				? `${away} already marked away on the rota.`
				: 'Nothing marked away in these weeks.'
	);

	function after(r: { type: string; data?: Record<string, unknown> }) {
		if (r.type !== 'success') return;
		waiting = [...new Set([...waiting, ...((r.data?.sent as string[] | undefined) ?? [])])];
		picked = [];
	}
	const serviceWords = (v: string) =>
		v === 'Both'
			? 'Both services'
			: v.includes('backup')
				? v.replace(/^(\w+), (\w+) backup$/, '$1, with $2 as a backup')
				: `${v} service`;
</script>

<svelte:head><title>When I can't serve · Crestview Media Team</title></svelte:head>

<div class="page-wrap">
	<PageHeader
		title="When I can't serve"
		lede="Tap the Sundays you can't do, so nobody puts you on."
		{status}
		back={{ href: '/my', label: 'My Sundays' }}
	/>

	{#if !data.on}
		<Card tone="warn" label="Saving is switched off">
			<p class="off">
				<Icon name="alert" size={20} />
				<span>
					Saving from this page isn't switched on yet, so it only shows what the rota has. Use the
					check-in form the coordinators send, or mark a single Sunday in
					<a href="/my/details#away">My details</a>.
				</span>
			</p>
		</Card>
	{/if}

	<form
		method="POST"
		use:busyEnhance={{ busy: (b) => (busy = b), reset: false, toast: true, after }}
	>
		<ul class="tiles" aria-label="The next Sundays">
			{#each data.tiles as t (t.date)}
				{@const d = dateTile(t.date)}
				{@const marked = picked.includes(t.date)}
				{@const sent = t.state === 'free' && waiting.includes(t.date)}
				<li>
					<label
						class="tile"
						class:marked={marked || sent}
						class:away={t.state === 'away'}
						class:mine={t.state === 'on'}
						class:fixed={t.state !== 'free' || !data.on || sent}
					>
						{#if t.state === 'free' && data.on && !sent}
							<input
								type="checkbox"
								name="away"
								value={t.date}
								checked={marked}
								onchange={() => (picked = toggle(picked, t.date))}
								aria-label="Can't do {longDate(t.date)}"
							/>
						{/if}
						<span class="date">
							<small>{d.month}</small>
							<strong>{d.day}</strong>
						</span>
						<span class="what">
							<span class="note">{t.note || d.weekday}</span>
							<span class="state">
								{#if t.state === 'on'}
									<Icon name="calendar" size={18} /> You're on
								{:else if t.state === 'away'}
									<Icon name="close" size={18} /> Away
								{:else if sent}
									<Icon name="clock" size={18} /> Sent
								{:else if marked}
									<Icon name="close" size={18} /> Can't do
								{:else if data.on}
									<Icon name="check" size={18} /> Free
								{:else}
									<Icon name="check" size={18} /> Not marked
								{/if}
							</span>
							{#if t.state === 'on'}
								<span class="jobs">{t.jobs}</span>
								<a href="/my/cant-make-it?id={encodeURIComponent(t.rowId)}">I can't make it</a>
							{:else if t.week && never.includes(t.week)}
								<span class="jobs">A {t.week} Sunday: you asked not to</span>
							{/if}
						</span>
					</label>
				</li>
			{/each}
		</ul>

		<div class="dash">
			<Card class="s-6 m-12" title="How often I'd like to serve" sem="dates">
				{#if data.on}
					<ChoiceGroup
						legend="How often"
						hint={[
							data.maxPerMonth ? `The rota says up to ${data.maxPerMonth} a month.` : '',
							often ? '' : 'Pick one before sending.'
						]
							.filter(Boolean)
							.join(' ')}
					>
						{#each data.often as o (o.value)}
							<ChoiceChip
								type="radio"
								name="often"
								value={String(o.value)}
								label={o.label}
								checked={often === String(o.value)}
								onchange={() => (often = String(o.value))}
							/>
						{/each}
					</ChoiceGroup>
				{:else}
					<p class="said">
						{data.maxPerMonth
							? `Up to ${data.maxPerMonth} a month, on the rota now.`
							: 'No number on the rota yet.'}
					</p>
				{/if}
			</Card>
			<Card class="s-6 m-12" title="Never these weeks" sem="dates">
				{#if data.on}
					<ChoiceGroup legend="Never on these Sundays of the month">
						{#each data.neverWeeks as w (w)}
							<ChoiceChip
								type="checkbox"
								name="never"
								value={w}
								label="{w} Sunday"
								checked={never.includes(w)}
								onchange={() => (never = toggle(never, w))}
							/>
						{/each}
					</ChoiceGroup>
				{:else}
					<p class="said">
						{data.never.length
							? `Not on the ${data.never.join(' or ')} Sunday of a month.`
							: 'No weeks ruled out.'}
					</p>
				{/if}
			</Card>
		</div>

		{#if data.on}
			<Card label="Send it">
				<div class="send">
					<Field
						type="select"
						label="Which service can you help at?"
						id="av-services"
						name="services"
						options={[
							{ value: '', label: 'Choose one' },
							...data.servicesChoices.map((v) => ({ value: v, label: serviceWords(v) }))
						]}
						bind:value={services}
					/>
					<Field
						type="select"
						label="Best way to reach you"
						id="av-contact"
						name="contact"
						options={[
							{ value: '', label: 'Choose one' },
							...data.contactChoices.map((v) => ({ value: v, label: v }))
						]}
						bind:value={contact}
					/>
					<Button type="submit" size="lg" icon="check" {busy}>Send to the rota</Button>
				</div>
				{#if form && 'input' in form}<p class="problem" role="alert">{form.message}</p>{/if}
				<p class="small">
					This is the team check-in. Taking an away day back is done in
					<a href="/my/details#away">My details</a>.
				</p>
			</Card>
		{/if}
	</form>
</div>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: var(--gutter, var(--s-4));
		min-width: 0;
	}
	.off {
		display: flex;
		gap: var(--s-3);
		margin: 0;
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-3);
		list-style: none;
		margin: 0;
		padding: 0;
	}
	@media (min-width: 700px) {
		.tiles {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	@media (min-width: 1280px) {
		.tiles {
			grid-template-columns: repeat(6, minmax(0, 1fr));
		}
	}
	.tiles li {
		display: flex;
		min-width: 0;
	}
	.tile {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		width: 100%;
		min-height: 9rem;
		padding: var(--s-3);
		border: 2px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
		cursor: pointer;
		transition:
			background-color var(--dur-2) var(--press),
			border-color var(--dur-2) var(--press),
			transform var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.tile:not(.fixed):hover {
			border-color: var(--ln2);
		}
	}
	.tile:not(.fixed):active {
		transform: scale(0.98);
	}
	.tile:focus-within {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.tile.fixed {
		cursor: default;
	}
	.tile.marked,
	.tile.away {
		border-color: var(--warn);
		background: var(--warnbg);
	}
	.tile.mine {
		border-color: var(--acc);
		background: var(--accbg);
	}
	/* The checkbox covers the tile: one big target, still a real control. */
	input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	.date {
		display: flex;
		align-items: baseline;
		gap: var(--s-2);
		font-variant-numeric: tabular-nums;
	}
	.date small {
		font-size: var(--t-sm);
		font-weight: 700;
		color: var(--ink2);
		text-transform: uppercase;
	}
	.date strong {
		font-size: var(--t-xl);
		line-height: 1;
	}
	.what {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		min-width: 0;
	}
	.note,
	.jobs {
		font-size: var(--t-sm);
		color: var(--ink2);
		overflow-wrap: anywhere;
	}
	.state {
		display: flex;
		align-items: center;
		gap: var(--s-1);
		font-weight: 700;
	}
	.what a {
		position: relative;
		font-size: var(--t-sm);
		min-height: var(--tap);
		display: inline-flex;
		align-items: center;
	}
	.send {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
		gap: var(--s-4);
		align-items: end;
	}
	.said {
		margin: 0;
	}
	.problem {
		color: var(--warn);
		font-weight: 600;
	}
	.small {
		margin: var(--s-3) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (prefers-reduced-motion: reduce) {
		.tile {
			transition: none;
		}
	}
</style>
