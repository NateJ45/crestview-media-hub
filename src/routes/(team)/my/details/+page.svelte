<script lang="ts">
	// My details (Form template): wishes (how often, which service, who with) and away
	// dates. Both save to the rota Sheet; a refusal shows what the Sheet says now. Marking a
	// day away asks once in a Sheet (it tells the coordinators); clearing it is one tap.
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';
	import {
		Badge,
		Button,
		Card,
		EmptyState,
		Field,
		ListRow,
		PageHeader,
		Sheet
	} from '#lib/components/ui/index.js';
	import { rise } from '#lib/motion.js';
	import { dayDate, longDate } from '#lib/team.js';
	import DateTile from '../DateTile.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Form fields start from the Sheet's values and stay as typed (bind:, not value=).
	let services = $state('');
	let maxPerMonth = $state('');
	let best = $state('');
	let never = $state<string[]>([]);
	let notRunning = $state(false);
	let withWho = $state('');
	let notWith = $state('');
	let fav = $state('');
	let loadedFrom = '';
	$effect(() => {
		const w = data.wishes;
		const key = JSON.stringify(w);
		if (!w || key === loadedFrom) return;
		loadedFrom = key;
		services = w.services;
		maxPerMonth = w.maxPerMonth;
		best = w.best;
		never = [...w.never];
		notRunning = w.notRunning;
		withWho = w.with;
		notWith = w.notWith;
		fav = w.fav;
	});

	let saving = $state(false);
	let awayBusy = $state<string | null>(null);
	// A saved change shows at once; the rota copy catches up a few seconds later.
	let pendingAway = $state<Record<string, boolean>>({});
	$effect(() => {
		// Once the copy agrees, let later changes (from the Sheet too) show again.
		const caught = data.away.filter((a) => pendingAway[a.id] === a.away).map((a) => a.id);
		if (caught.length) {
			const next = { ...pendingAway };
			for (const id of caught) delete next[id];
			pendingAway = next;
		}
	});
	const awayRows = $derived(data.away.map((a) => ({ ...a, away: pendingAway[a.id] ?? a.away })));
	const awayCount = $derived(awayRows.filter((a) => a.away).length);

	const wishMsg = $derived(form?.form === 'wishes' ? form : null);
	const awayMsg = $derived(form?.form === 'away' ? form : null);
	const ordinal = {
		'1st': 'First',
		'2nd': 'Second',
		'3rd': 'Third',
		'4th': 'Fourth',
		'5th': 'Fifth'
	};

	// The "Mark away" sheet.
	type AwayRow = (typeof awayRows)[number];
	let askOpen = $state(false);
	let asking = $state<AwayRow | null>(null);
	function ask(a: AwayRow, e: MouseEvent) {
		e.preventDefault();
		asking = a;
		askOpen = true;
	}

	function awayEnhance(a: AwayRow, want: boolean): SubmitFunction {
		return () => {
			awayBusy = a.id;
			return async ({ result, update }) => {
				if (result.type === 'success') pendingAway = { ...pendingAway, [a.id]: want };
				await update({ reset: false });
				awayBusy = null;
				askOpen = false;
			};
		};
	}
</script>

<svelte:head><title>My details · Crestview Media Team</title></svelte:head>

{#snippet note(msg: { message?: string; current?: string | null } & Record<string, unknown>)}
	{@const bad = 'current' in msg}
	<div class={bad ? 'note-bad' : 'note-good'} role="status" transition:rise>
		<p class="note-line">
			{#if !bad}<Icon name="check" size={20} stroke={2.6} />{/if}
			{msg.message}
		</p>
		{#if bad && msg.current}<p class="now">{msg.current}</p>{/if}
	</div>
{/snippet}

<div class="page-wrap">
	<PageHeader
		title="My details"
		lede="How often you'd like to serve, and the Sundays you're away. The coordinators plan from this."
	>
		{#snippet meta()}
			{#if awayCount}<Badge tone="warn" dot>
					Away {awayCount}
					{awayCount === 1 ? 'Sunday' : 'Sundays'}
				</Badge>{/if}
		{/snippet}
	</PageHeader>

	<div class="grid-main">
		<Card pad="lg" label="My learning">
			<h2 class="h2">My learning</h2>
			<ul class="learn">
				{#each data.learning as l (l.job)}
					<li style:--job={`var(--${l.tone})`}>
						<span class="ldot" aria-hidden="true"></span>
						<strong>{l.label}</strong>
						<span>
							{l.level || 'Not started'}{#if l.total}, {l.done} of {l.total} steps{/if}
						</span>
					</li>
				{/each}
			</ul>
			<Button href="/my/learn" variant="secondary" iconEnd="arrow-right">Open my learning</Button>
		</Card>
		<Card pad="lg" label="My wishes">
			<h2 class="h2">My wishes</h2>
			{#if !data.wishes}
				<EmptyState title="We couldn't find you on the Roster" icon="user">
					Ask a coordinator to check your name is there, then come back.
				</EmptyState>
			{:else}
				<form
					method="POST"
					action="?/wishes"
					class="form"
					use:enhance={() => {
						saving = true;
						return async ({ update }) => {
							await update({ reset: false });
							saving = false;
						};
					}}
				>
					<Field label="Which service" id="services">
						{#snippet children(a)}
							<select class="input" name="services" {...a} bind:value={services}>
								<option value="">Not set</option>
								{#each data.choices.services as o (o)}<option value={o}>{o}</option>{/each}
							</select>
						{/snippet}
					</Field>
					<div class="two">
						<Field label="Most Sundays a month" id="max">
							{#snippet children(a)}
								<select class="input" name="maxPerMonth" {...a} bind:value={maxPerMonth}>
									<option value="">Not set</option>
									{#each data.choices.maxPerMonth as o (o)}<option value={o}>{o}</option>{/each}
								</select>
							{/snippet}
						</Field>
						<Field label="Best way to reach you" id="best">
							{#snippet children(a)}
								<select class="input" name="best" {...a} bind:value={best}>
									<option value="">Not set</option>
									{#each data.choices.contact as o (o)}<option value={o}>{o}</option>{/each}
								</select>
							{/snippet}
						</Field>
					</div>

					<fieldset class="set">
						<legend class="lab">Sundays of the month I can't do</legend>
						<div class="checks">
							{#each data.choices.never as w (w)}
								<label class="chk tap">
									<input type="checkbox" name="never" value={w} bind:group={never} />
									<span class="box" aria-hidden="true">
										<Icon name="check" size={20} stroke={3} />
									</span>
									<span>{ordinal[w as keyof typeof ordinal]}</span>
								</label>
							{/each}
						</div>
					</fieldset>

					<label class="chk tap wide">
						<input type="checkbox" name="notRunning" value="Yes" bind:checked={notRunning} />
						<span class="box" aria-hidden="true"><Icon name="check" size={20} stroke={3} /></span>
						<span>Not two Sundays in a row, please</span>
					</label>

					<div class="two">
						<Field
							label="I like serving with"
							id="with"
							name="with"
							list="rota-names"
							autocomplete="off"
							hint="Rota names, with commas between them"
							bind:value={withWho}
						/>
						<Field
							label="Please not with"
							id="notwith"
							name="notWith"
							list="rota-names"
							autocomplete="off"
							hint="Only the coordinators see this"
							bind:value={notWith}
						/>
					</div>
					<datalist id="rota-names">
						{#each data.others as n (n)}<option value={n}></option>{/each}
					</datalist>

					<Field label="Favourite job" id="fav">
						{#snippet children(a)}
							<select class="input" name="fav" {...a} bind:value={fav}>
								<option value="">No favourite</option>
								{#each data.choices.fav as o (o)}<option value={o}>{o}</option>{/each}
							</select>
						{/snippet}
					</Field>

					{#if wishMsg}{@render note(wishMsg)}{/if}
					<Button type="submit" size="lg" full disabled={saving}>
						{saving ? 'Saving...' : 'Save my wishes'}
					</Button>
					<p class="quiet">These are wishes, not rules: the rota still fills every job first.</p>
				</form>
			{/if}
		</Card>

		<div id="away" class="away-col">
			<Card title="Sundays I'm away" pad="flush">
				<p class="quiet card-lede">
					Mark the days you can't serve. On a day you already have a job, use "I can't make it" so
					the coordinators find cover.
				</p>
				{#if awayMsg}<div class="msg">{@render note(awayMsg)}</div>{/if}
				{#if awayRows.length}
					<ul class="ui-list">
						{#each awayRows as a (a.id)}
							<ListRow
								title={dayDate(a.date)}
								meta={a.note || (a.jobs ? `You're on ${a.jobs}` : a.away ? "You're away" : 'Free')}
							>
								{#snippet leading()}<DateTile date={a.date} />{/snippet}
								{#snippet trailing()}
									{#if a.jobs && !a.away}
										<Button
											variant="quiet"
											href="/my/cant-make-it?id={encodeURIComponent(a.id)}"
											aria-label="I can't make it on {longDate(a.date)}"
										>
											I can't make it
										</Button>
									{:else}
										<form method="POST" action="?/away" use:enhance={awayEnhance(a, !a.away)}>
											<input type="hidden" name="id" value={a.id} />
											<input type="hidden" name="away" value={a.away ? '0' : '1'} />
											{#if a.away}
												<button
													class="pill on tap"
													type="submit"
													aria-pressed="true"
													aria-label="Away on {longDate(a.date)}. Tap if you're free after all"
													disabled={awayBusy === a.id}
												>
													{#if awayBusy === a.id}Saving...{:else}<Icon
															name="check"
															size={18}
															stroke={2.8}
														/> Away{/if}
												</button>
											{:else}
												<button
													class="pill tap"
													type="submit"
													aria-pressed="false"
													aria-label="Mark away on {longDate(a.date)}"
													disabled={awayBusy === a.id}
													onclick={(e) => ask(a, e)}
												>
													Mark away
												</button>
											{/if}
										</form>
									{/if}
								{/snippet}
							</ListRow>
						{/each}
					</ul>
				{:else}
					<p class="side-empty">No Sundays on the rota yet.</p>
				{/if}
			</Card>
		</div>
	</div>
</div>

<Sheet bind:open={askOpen} title="Away that Sunday?">
	{#if asking}
		{@const a = asking}
		<div class="ask">
			<div class="ask-day">
				<DateTile date={a.date} size="lg" />
				<p class="ask-date">{longDate(a.date)}</p>
			</div>
			<p class="quiet">
				The coordinators will see you're away and won't put you on. You can change it back here any
				time.
			</p>
			<form method="POST" action="?/away" class="ask-form" use:enhance={awayEnhance(a, true)}>
				<input type="hidden" name="id" value={a.id} />
				<input type="hidden" name="away" value="1" />
				<Button type="submit" size="lg" full disabled={awayBusy === a.id}>
					{awayBusy === a.id ? 'Saving...' : "Yes, I'm away that day"}
				</Button>
				<Button variant="quiet" full onclick={() => (askOpen = false)}>Not now</Button>
			</form>
		</div>
	{/if}
</Sheet>

<style>
	.h2 {
		font-size: var(--t-md);
		font-weight: 700;
	}
	.form {
		margin-top: var(--s-5);
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
	}
	.two {
		display: grid;
		gap: var(--s-5);
	}
	@media (min-width: 640px) {
		.two {
			grid-template-columns: 1fr 1fr;
		}
	}
	.set {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.lab {
		padding: 0;
		font-weight: 700;
	}
	.checks {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.chk {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--btn-h);
		padding: var(--s-2) var(--s-4) var(--s-2) var(--s-3);
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: inset 0 0 0 2px var(--ln2);
		cursor: pointer;
		font-weight: 600;
		transition:
			background-color var(--dur-1) var(--press),
			box-shadow var(--dur-1) var(--press);
	}
	.chk.wide {
		align-self: flex-start;
	}
	.chk input {
		position: absolute;
		opacity: 0;
		inset: 0;
		margin: 0;
		cursor: pointer;
	}
	.chk .box {
		width: 28px;
		height: 28px;
		border-radius: var(--r-sm);
		display: flex;
		align-items: center;
		justify-content: center;
		box-shadow: inset 0 0 0 2px var(--ink3);
		color: transparent;
		transition:
			background-color var(--dur-2) var(--ease-out),
			color var(--dur-2) var(--ease-out),
			transform var(--dur-2) var(--ease-spring);
	}
	.chk:has(input:checked) {
		background: var(--accbg);
		box-shadow: inset 0 0 0 2px var(--acc);
	}
	.chk:has(input:checked) .box {
		background: var(--acc);
		color: var(--sf);
		box-shadow: none;
	}
	.chk:has(input:focus-visible) {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	@media (hover: hover) {
		.chk:hover {
			box-shadow: inset 0 0 0 2px var(--ink3);
		}
	}
	.quiet {
		color: var(--ink2);
	}
	.note-line {
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	.now {
		margin-top: 6px;
		font-weight: 400;
	}
	.away-col {
		scroll-margin-top: var(--s-6);
	}
	.card-lede {
		padding: var(--s-4) var(--s-5) var(--s-3);
	}
	.msg {
		padding: 0 var(--s-5) var(--s-3);
	}
	.side-empty {
		padding: var(--s-4) var(--s-5) var(--s-5);
		color: var(--ink2);
	}
	.pill {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--tap);
		padding: 0 var(--s-4);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: inset 0 0 0 2px var(--ln2);
		color: var(--acc);
		font: inherit;
		font-weight: 700;
		white-space: nowrap;
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--press),
			box-shadow var(--dur-1) var(--press);
	}
	.pill.on {
		background: var(--warnbg);
		color: var(--warn);
		box-shadow: inset 0 0 0 2px var(--warn);
	}
	@media (hover: hover) {
		.pill:hover {
			box-shadow: inset 0 0 0 2px var(--acc);
		}
		.pill.on:hover {
			box-shadow: inset 0 0 0 2px var(--warn);
		}
	}
	.pill:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.pill:disabled {
		opacity: 0.7;
		cursor: progress;
	}
	.ask {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.ask-day {
		display: flex;
		align-items: center;
		gap: var(--s-4);
	}
	.ask-date {
		font-family: var(--serif);
		font-size: var(--t-lg);
		font-weight: 600;
	}
	.ask-form {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	@media (prefers-reduced-motion: reduce) {
		.chk .box {
			transition: none;
		}
	}
	.learn {
		list-style: none;
		margin: 0 0 var(--s-4);
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.learn li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	.ldot {
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--job);
	}
</style>
