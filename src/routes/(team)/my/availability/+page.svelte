<script lang="ts">
	// The availability picker: twelve Sundays as tiles filling the width; tap one to say you
	// can't. A day you already have a job on points to "I can't make it" instead. With AWAY_HUB
	// off it saves through the check-in (read only while that is switched off), never kept in the
	// hub; with it on, AwayHub saves to the hub first (docs/REFERENCE.md "Away dates in the hub").
	import { untrack } from 'svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { page } from '$app/state';
	import {
		AutoGrid,
		Button,
		Card,
		Chip,
		ChipRow,
		Field,
		PageHeader
	} from '#lib/components/ui/index.js';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import AvailabilityTile from '#lib/components/team/AvailabilityTile.svelte';
	import AwayHub from '#lib/components/team/AwayHub.svelte';
	import MonthRows from '#lib/components/team/MonthRows.svelte';
	import ChoiceGroup from '#lib/components/ChoiceGroup.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let picked = $state<string[]>([]);
	// Tiles changed in AwayHub and not saved yet (hub on).
	let changed = $state(0);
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
	// With the hub on: two views of this page, as chips ("How often" needs the check-in on).
	const view = $derived(
		data.hub && data.on && page.url.searchParams.get('view') === 'often' ? 'often' : 'days'
	);
	const hubStatus = $derived(
		changed
			? `${changed} changed, not saved yet`
			: away
				? `${away} ${away === 1 ? 'day' : 'days'} away`
				: 'Nothing marked'
	);
	const status = $derived(
		changed
			? `${changed} changed, not saved yet.`
			: picked.length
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
		status={data.hub ? hubStatus : status}
		back={{ href: '/my', label: 'My Sundays' }}
	/>

	{#if data.hub}
		{#if data.on}
			<ChipRow kind="views" label="When I can't serve">
				<Chip label="Days away" selected={view === 'days'} href="/my/availability" replace />
				<Chip
					label="How often"
					selected={view === 'often'}
					href="/my/availability?view=often"
					replace
				/>
			</ChipRow>
		{/if}
		<AwayHub {data} {form} {view} bind:changed />
	{:else}
		{#if !data.on}
			<Card tone="warn" label="Saving is switched off">
				<p class="cluster">
					<Icon name="alert" size={20} />
					<span>
						Saving from this page isn't switched on yet, so it only shows what the rota has. Use the
						check-in form the leaders send, or mark a single Sunday in
						<a href="/my/details#away">My details</a>.
					</span>
				</p>
			</Card>
		{/if}

		<form
			class="stack"
			method="POST"
			action="?/often"
			use:busyEnhance={{ busy: (b) => (busy = b), reset: false, toast: true, after }}
		>
			<MonthRows items={data.tiles} label="The next Sundays" tour="away-tiles">
				{#snippet item(t)}
					<AvailabilityTile
						tile={t}
						on={data.on}
						marked={picked.includes(t.date)}
						sent={t.state === 'free' && waiting.includes(t.date)}
						never={!!t.week && never.includes(t.week)}
						ontoggle={() => (picked = toggle(picked, t.date))}
					/>
				{/snippet}
			</MonthRows>

			<div class="dash">
				<Card tour="how-often" class="s-6 m-12" title="How often I'd like to serve" sem="dates">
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
						<p>
							{data.maxPerMonth
								? `Up to ${data.maxPerMonth} a month, on the rota now.`
								: 'No number on the rota yet.'}
						</p>
					{/if}
				</Card>
				<Card tour="never-weeks" class="s-6 m-12" title="Never these weeks" sem="dates">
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
						<p>
							{data.never.length
								? `Not on the ${data.never.join(' or ')} Sunday of a month.`
								: 'No weeks ruled out.'}
						</p>
					{/if}
				</Card>
			</div>

			{#if data.on}
				<Card tour="away-send" label="Send it">
					<AutoGrid min="14rem" gap="var(--s-4)" align="end">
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
					</AutoGrid>
					{#if form && 'input' in form}<p class="note-bad" role="alert">{form.message}</p>{/if}
					<p class="fine">
						This is the team check-in. Taking an away day back is done in
						<a href="/my/details#away">My details</a>.
					</p>
				</Card>
			{/if}
		</form>
	{/if}
</div>
