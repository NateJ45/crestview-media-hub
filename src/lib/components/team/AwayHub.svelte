<script lang="ts">
	// "When I can't serve" while the hub holds away dates (AWAY_HUB on, README "Away dates in
	// the hub"): tiles to mark or take back, a stretch, "never" weeks and the person's own times
	// away. Each form posts its own action on the page; the server saves to the hub first, then
	// the Sheet. The check-in answers (how often, which service) still need FORMS_IN_APP.
	import { untrack } from 'svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { AutoGrid, Button, Card, Field } from '#lib/components/ui/index.js';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import ChoiceGroup from '#lib/components/ChoiceGroup.svelte';
	import AvailabilityTile from '#lib/components/team/AvailabilityTile.svelte';

	type Tile = {
		date: string;
		state: 'free' | 'on' | 'away';
		note: string;
		jobs: string;
		rowId: string;
		week: string;
	};
	interface Data {
		on: boolean;
		today: string;
		stretchMax: number;
		mine: { id: number; what: string; waiting: boolean }[];
		tiles: Tile[];
		often: { value: number | string; label: string }[];
		neverWeeks: string[];
		servicesChoices: string[];
		contactChoices: string[];
		defaults: { often: string; services: string; contact: string };
		maxPerMonth: string;
		never: string[];
	}

	let {
		data,
		form,
		changed = $bindable(0)
	}: {
		data: Data;
		/** The page's form answer (the check-in's refusal shows under its button). */
		form: { message?: string; input?: unknown } | null | undefined;
		/** Tiles picked and not saved yet, for the page header. */
		changed?: number;
	} = $props();

	let picked = $state<string[]>([]);
	let backs = $state<string[]>([]);
	let from = $state('');
	let to = $state('');
	let week = $state('0');
	let busyDays = $state(false);
	let busyStretch = $state(false);
	let busyWeeks = $state(false);
	let busy = $state(false);
	let often = $state(untrack(() => data.defaults.often));
	let services = $state(untrack(() => data.defaults.services));
	let contact = $state(untrack(() => data.defaults.contact));
	let never = $state<string[]>(untrack(() => [...data.never]));
	$effect(() => {
		changed = picked.length + backs.length;
	});
	const weekOptions = $derived([
		{ value: '0', label: 'Every day in it' },
		...data.neverWeeks.map((w, i) => ({ value: String(i + 1), label: `Only the ${w} Sunday` }))
	]);
	const toggle = (list: string[], v: string) =>
		list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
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
		<Button type="submit" icon="check" busy={busyDays} disabled={!picked.length && !backs.length}>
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
				<Button type="submit" icon="check" busy={busyStretch} disabled={!from || !to}>Save</Button>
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
	/* The button keeps to the right edge, wrapped or not, so the column reads straight. */
	.mine li form {
		margin-inline-start: auto;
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
