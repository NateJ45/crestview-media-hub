<script lang="ts">
	// "When I can't serve", the hub holding away dates (docs/REFERENCE.md "Away dates in the hub"). Two views (the page's chips): "Days away" (tiles to mark or take back, then two
	// summary rows, "Away for a while" and "Never these weeks", each opening a sheet with Clear
	// and Save, then "My times away", always shown) and "How often" (the check-in answers, which
	// still need FORMS_IN_APP). One docked save per view: "Mark 2 days away" or "Take back 1 day" for the tiles, "Send to
	// the rota" for how often. Same actions and fields as before; the server saves to the hub
	// first, then the rota's own record.
	import { serviceName } from '#lib/catalog.js';
	import { untrack } from 'svelte';
	import { busyEnhance, menuAction } from '#lib/forms/enhance.js';
	import { Overlay } from '#lib/forms/overlay.svelte.js';
	import { contextMenu } from '#lib/components/ui/context-menu.svelte.js';
	import {
		ActionBar,
		AutoGrid,
		Button,
		Card,
		EmptyState,
		Field,
		ListRow,
		Sheet
	} from '#lib/components/ui/index.js';
	import ChoiceChip from '#lib/components/ChoiceChip.svelte';
	import ChoiceGroup from '#lib/components/ChoiceGroup.svelte';
	import AvailabilityTile from '#lib/components/team/AvailabilityTile.svelte';
	import MonthRows from '#lib/components/team/MonthRows.svelte';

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
		view = 'days',
		changed = $bindable(0)
	}: {
		data: Data;
		/** Which of the two views is showing ("How often" only while the check-in is on). */
		view?: 'days' | 'often';
		/** The page's form answer (the check-in's refusal shows under its button). */
		form: { message?: string; input?: unknown } | null | undefined;
		/** Tiles picked and not saved yet, for the page header. */
		changed?: number;
	} = $props();
	// "Take back" on a marked date shows at once (DESIGN.md "Saves that show at once"): the row
	// goes before the hub answers and comes back with an error toast if it refuses.
	const takenBack = new Overlay<boolean>();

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
		stretchOpen = false;
	}
	let stretchOpen = $state(false);
	let weeksOpen = $state(false);
	// The sheet's ticks start from what is saved each time it opens.
	function openWeeks() {
		never = [...data.never];
		weeksOpen = true;
	}
	const neverWords = $derived(
		data.never.length
			? `Never: ${data.never.map((w) => `${w} Sundays`).join(', ')}`
			: 'No weeks ruled out'
	);
	// The button says what the save does: mark days away, take days back, or both (flow audit
	// 2026-12-11: "Save 1 day" for a take-back read like adding a day).
	const dayCount = $derived.by(() => {
		const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
		if (picked.length && backs.length) return `Save ${days(picked.length + backs.length)}`;
		if (backs.length) return `Take back ${days(backs.length)}`;
		if (picked.length) return `Mark ${days(picked.length)} away`;
		return 'Save these days';
	});
	const showOften = $derived(view === 'often' && data.on);
	const serviceWords = (v: string) =>
		v === 'Both'
			? 'Both services'
			: v.includes('backup')
				? v.replace(
						/^(\w+), (\w+) backup$/,
						(_, a, b) => `${serviceName(a)}, with ${serviceName(b)} as a backup`
					)
				: `${serviceName(v)} service`;
</script>

{#if !showOften}
	<div class="days">
		<form
			id="away-days"
			class="stack"
			method="POST"
			action="?/days"
			use:busyEnhance={{ busy: (b) => (busyDays = b), toast: true, after: afterDays }}
		>
			<MonthRows items={data.tiles} label="The next Sundays" tour="away-tiles">
				{#snippet item(t)}
					<AvailabilityTile
						tile={t}
						on
						marked={picked.includes(t.date)}
						back={backs.includes(t.date)}
						sent={false}
						never={!!t.week && data.never.includes(t.week)}
						ontoggle={() => (picked = toggle(picked, t.date))}
						onback={() => (backs = toggle(backs, t.date))}
					/>
				{/snippet}
			</MonthRows>
			<p class="fine">Tap a Sunday to mark it, tap an away one to take it back.</p>
			<!-- Without scripts there is no docked bar: the form keeps its own button. -->
			<p class="nojs"><Button type="submit" icon="check">Save these days</Button></p>
		</form>

		<div class="side stack">
			<Card title="Longer or regular" sem="dates" pad="flush" tour="never-weeks">
				<ul class="ui-list">
					<ListRow
						title="Away for a while"
						meta="Pick a first and last day"
						onclick={() => (stretchOpen = true)}
					/>
					<ListRow title="Never these weeks" meta={neverWords} onclick={openWeeks} />
				</ul>
			</Card>
			<Card
				title="My times away"
				sem="dates"
				figure={data.mine.length || undefined}
				pad={data.mine.length ? 'md' : 'line'}
			>
				{#if data.mine.length}
					<ul class="mine">
						{#each data.mine as m (m.id)}
							<li
								hidden={takenBack.shown(String(m.id), false)}
								use:contextMenu={() => ({
									label: m.what,
									groups: [
										[
											{
												label: 'Take back',
												icon: 'close',
												onselect: () =>
													void takenBack.run(String(m.id), true, () =>
														menuAction('?/end', { id: String(m.id) })
													)
											}
										]
									]
								})}
							>
								<span class="what">
									<strong>{m.what}</strong>
									{#if m.waiting}<small>Not on the rota yet</small>{/if}
								</span>
								<form
									method="POST"
									action="?/end"
									use:busyEnhance={takenBack.enhance(String(m.id), true, { toast: true })}
								>
									<input type="hidden" name="id" value={m.id} />
									<Button type="submit" size="sm" variant="quiet" icon="close">Take back</Button>
								</form>
							</li>
						{/each}
					</ul>
				{:else}
					<EmptyState variant="line" title="Nothing marked" />
				{/if}
			</Card>
		</div>
	</div>

	<Sheet bind:open={stretchOpen} title="Away for a while">
		<form
			id="away-stretch"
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
			<p class="fine">Up to {data.stretchMax} days at a time. Any job you hold stays yours.</p>
		</form>
		{#snippet footer()}
			<Button
				variant="secondary"
				disabled={busyStretch || (!from && !to && week === '0')}
				onclick={() => {
					from = '';
					to = '';
					week = '0';
				}}
			>
				Clear
			</Button>
			<Button type="submit" form="away-stretch" busy={busyStretch} disabled={!from || !to}>
				Save
			</Button>
		{/snippet}
	</Sheet>

	<Sheet bind:open={weeksOpen} title="Never these weeks">
		<form
			id="away-weeks"
			class="stack"
			method="POST"
			action="?/weeks"
			use:busyEnhance={{
				busy: (b) => (busyWeeks = b),
				toast: true,
				reset: false,
				after: (r) => {
					if (r.type === 'success') weeksOpen = false;
				}
			}}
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
			<p class="fine">Leaders put you on these weeks only when nobody else can.</p>
		</form>
		{#snippet footer()}
			<Button
				variant="secondary"
				disabled={busyWeeks || !never.length}
				onclick={() => (never = [])}
			>
				Clear
			</Button>
			<Button type="submit" form="away-weeks" busy={busyWeeks}>Save</Button>
		{/snippet}
	</Sheet>
{:else}
	<form
		id="away-often"
		method="POST"
		action="?/often"
		use:busyEnhance={{ busy: (b) => (busy = b), reset: false, toast: true }}
	>
		<Card title="How often I'd like to serve" sem="dates">
			<div class="stack">
				<ChoiceGroup
					legend="How often"
					hint={data.maxPerMonth ? `The rota says up to ${data.maxPerMonth} a month.` : ''}
					cols={data.often.length % 2 ? data.often.length : 4}
				>
					{#each data.often as o (o.value)}
						<ChoiceChip
							shape="tile"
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
				</AutoGrid>
				{#if form && 'input' in form}<p class="note-bad" role="alert">{form.message}</p>{/if}
				<p class="nojs"><Button type="submit" icon="check">Send to the rota</Button></p>
			</div>
		</Card>
	</form>
{/if}

<!-- One docked save for the view in front: the tiles, or the check-in answers. -->
<ActionBar
	desktop="foot"
	note={showOften ? 'This goes to the rota.' : undefined}
	primary={showOften
		? { label: 'Send to the rota', type: 'submit', form: 'away-often', icon: 'check', busy }
		: {
				label: dayCount,
				type: 'submit',
				form: 'away-days',
				icon: 'check',
				busy: busyDays,
				disabled: !picked.length && !backs.length,
				disabledReason: 'Tap a Sunday to mark it.'
			}}
/>

<style>
	/* Tiles across the width; from 1280px the two rows and "My times away" sit beside them. */
	.days {
		display: grid;
		gap: var(--gutter);
		min-width: 0;
	}
	.days > * {
		min-width: 0;
	}
	@media (min-width: 1280px) {
		.days {
			grid-template-columns: minmax(0, 1fr) minmax(0, 22rem);
			align-items: start;
		}
	}
	.side {
		gap: var(--gutter);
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
		min-height: var(--tap);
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
