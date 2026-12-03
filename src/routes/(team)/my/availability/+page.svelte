<script lang="ts">
	// The availability picker: twelve Sundays as tiles filling the width; tap one to say you
	// can't. A day you already have a job on points to "I can't make it" instead. Saved through
	// the check-in (so it is read only while that is switched off), never kept in the hub.
	import { untrack } from 'svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { AutoGrid, Button, Card, Field, PageHeader } from '#lib/components/ui/index.js';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import AvailabilityTile from '#lib/components/team/AvailabilityTile.svelte';
	import ChoiceGroup from '../ChoiceGroup.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let picked = $state<string[]>([]);
	// Away days picked to take back (only while the hub holds away dates).
	let backs = $state<string[]>([]);
	let from = $state('');
	let to = $state('');
	let week = $state('0');
	let busyDays = $state(false);
	let busyStretch = $state(false);
	let busyWeeks = $state(false);
	const weekOptions = $derived([
		{ value: '0', label: 'Every day in it' },
		...data.neverWeeks.map((w, i) => ({ value: String(i + 1), label: `Only the ${w} Sunday` }))
	]);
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
		picked.length || backs.length
			? `${picked.length + backs.length} changed, not saved yet.`
			: away
				? `${away} already marked away on the rota.`
				: 'Nothing marked away in these weeks.'
	);

	function after(r: { type: string; data?: Record<string, unknown> }) {
		if (r.type !== 'success') return;
		waiting = [...new Set([...waiting, ...((r.data?.sent as string[] | undefined) ?? [])])];
		picked = [];
	}
	function afterDays(r: { type: string }) {
		if (r.type !== 'success') return;
		picked = [];
		backs = [];
	}
	function afterStretch(r: { type: string }) {
		if (r.type !== 'success') return;
		from = '';
		to = '';
		week = '0';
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

	{#if data.hub}
		<form
			class="stack"
			method="POST"
			action="?/days"
			use:busyEnhance={{ busy: (b) => (busyDays = b), toast: true, after: afterDays }}
		>
			<AutoGrid as="ul" min="9.5rem" label="The next Sundays" tour="away-tiles">
				{#each data.tiles as t (t.date)}
					<li>
						<AvailabilityTile
							tile={t}
							on
							hub
							marked={picked.includes(t.date)}
							back={backs.includes(t.date)}
							sent={false}
							never={!!t.week && data.never.includes(t.week)}
							ontoggle={() => (picked = toggle(picked, t.date))}
							onback={() => (backs = toggle(backs, t.date))}
						/>
					</li>
				{/each}
			</AutoGrid>
			<div class="save-row">
				<p class="fine">Tap a Sunday to mark it, tap an away one to take it back.</p>
				<Button
					type="submit"
					icon="check"
					busy={busyDays}
					disabled={!picked.length && !backs.length}
				>
					Save these days
				</Button>
			</div>
		</form>

		<div class="dash">
			<Card class="s-6 m-12" title="Away for a while" sem="dates" tour="away-stretch">
				<form
					class="stack"
					method="POST"
					action="?/stretch"
					use:busyEnhance={{
						busy: (b) => (busyStretch = b),
						toast: true,
						reset: false,
						after: afterStretch
					}}
				>
					<AutoGrid min="11rem" gap="var(--s-4)" align="end">
						<Field
							type="date"
							label="First day"
							id="av-from"
							name="from"
							min={data.today}
							bind:value={from}
						/>
						<Field
							type="date"
							label="Last day"
							id="av-to"
							name="to"
							min={from || data.today}
							bind:value={to}
						/>
						<Field
							type="select"
							label="Which days"
							id="av-week"
							name="week"
							options={weekOptions}
							bind:value={week}
						/>
					</AutoGrid>
					<div class="save-row">
						<p class="fine">
							Up to {data.stretchMax} days at a time. Any job you hold stays yours.
						</p>
						<Button type="submit" icon="check" busy={busyStretch} disabled={!from || !to}>
							Save
						</Button>
					</div>
				</form>
			</Card>
			<Card class="s-6 m-12" title="Never these weeks" sem="dates" tour="never-weeks">
				<form
					class="stack"
					method="POST"
					action="?/weeks"
					use:busyEnhance={{ busy: (b) => (busyWeeks = b), toast: true, reset: false }}
				>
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
					<div class="save-row">
						<p class="fine">Coordinators put you on these weeks only when nobody else can.</p>
						<Button type="submit" icon="check" busy={busyWeeks}>Save weeks</Button>
					</div>
				</form>
			</Card>
			{#if data.mine.length}
				<Card class="s-12" title="My times away" sem="dates">
					<ul class="mine">
						{#each data.mine as m (m.id)}
							<li>
								<span class="what">
									<strong>{m.what}</strong>
									{#if m.waiting}<small>Not on the rota Sheet yet</small>{/if}
								</span>
								<form method="POST" action="?/end" use:busyEnhance={{ toast: true }}>
									<input type="hidden" name="id" value={m.id} />
									<Button type="submit" variant="quiet" icon="close">Take back</Button>
								</form>
							</li>
						{/each}
					</ul>
				</Card>
			{/if}
		</div>

		{#if data.on}
			<form method="POST" use:busyEnhance={{ busy: (b) => (busy = b), reset: false, toast: true }}>
				<Card title="How often I'd like to serve" sem="dates">
					<div class="stack">
						<ChoiceGroup
							legend="How often"
							hint={data.maxPerMonth ? `The rota says up to ${data.maxPerMonth} a month.` : ''}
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
							<Button type="submit" icon="check" {busy}>Send to the rota</Button>
						</AutoGrid>
						{#if form && 'input' in form}<p class="note-bad" role="alert">{form.message}</p>{/if}
					</div>
				</Card>
			</form>
		{/if}
	{:else}
		{#if !data.on}
			<Card tone="warn" label="Saving is switched off">
				<p class="cluster">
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
			class="stack"
			method="POST"
			use:busyEnhance={{ busy: (b) => (busy = b), reset: false, toast: true, after }}
		>
			<AutoGrid as="ul" min="9.5rem" label="The next Sundays" tour="away-tiles">
				{#each data.tiles as t (t.date)}
					{@const marked = picked.includes(t.date)}
					{@const sent = t.state === 'free' && waiting.includes(t.date)}
					<li>
						<AvailabilityTile
							tile={t}
							on={data.on}
							{marked}
							{sent}
							never={!!t.week && never.includes(t.week)}
							ontoggle={() => (picked = toggle(picked, t.date))}
						/>
					</li>
				{/each}
			</AutoGrid>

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

<style>
	.save-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.save-row .fine {
		flex: 1 1 14rem;
		margin: 0;
	}
	.mine {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.mine li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: 48px;
		border-bottom: 1px solid var(--ln);
	}
	.mine li:last-child {
		border-bottom: 0;
	}
	.mine .what {
		display: grid;
		min-width: 0;
	}
	.mine small {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
