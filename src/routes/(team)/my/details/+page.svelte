<script lang="ts">
	// My details, two views. Profile: picture, about me and what teammates see, one Save. Availability: away
	// dates, wishes (how often, which service, who with) and learning. Both save to the rota Sheet; a refusal shows what the Sheet says now. Marking a
	// day away asks once in a Sheet (it tells the coordinators); clearing it is one tap.
	import { busyEnhance, type BusyEnhanceOptions } from '#lib/forms/enhance.js';
	import Icon from '#lib/components/Icon.svelte';
	import {
		Button,
		Card,
		EmptyState,
		Field,
		FormLayout,
		ListRow,
		PageHeader,
		Sheet,
		Tabs
	} from '#lib/components/ui/index.js';
	import { page } from '$app/state';
	import { rise } from '#lib/motion.js';
	import { dayDate, longDate } from '#lib/team.js';
	import DateTile from '#lib/components/team/DateTile.svelte';
	import ProfileCards from '#lib/components/profile/ProfileCards.svelte';
	import SettingsGroup from '#lib/components/ui/SettingsGroup.svelte';
	import OwnRecord from '#lib/components/minors/OwnRecord.svelte';
	import GuardianCard from '#lib/components/team/GuardianCard.svelte';
	import ChildDevices from '#lib/components/team/ChildDevices.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	// Two views of one page: who I am to the team (one Save), and when I can serve.
	const availability = $derived(page.url.searchParams.get('view') === 'availability');
	const viewTabs = [
		{ href: '/my/details', label: 'Profile' },
		{ href: '/my/details?view=availability', label: 'Availability' }
	];
	const opts = (a: string[]) => a.map((v) => ({ value: v, label: v }));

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

	// Marking away tells the coordinators, so it has no Undo; clearing it is one more tap.
	function awayEnhance(a: AwayRow, want: boolean): BusyEnhanceOptions {
		return {
			busy: (b) => (awayBusy = b ? a.id : null),
			reset: false,
			after: (result) => {
				if (result.type === 'success') pendingAway = { ...pendingAway, [a.id]: want };
				askOpen = false;
			}
		};
	}
</script>

<svelte:head><title>My details · Crestview Media Team</title></svelte:head>

{#snippet note(msg: { message?: string; current?: string | null } & Record<string, unknown>)}
	{@const bad = 'current' in msg}
	<div class={bad ? 'note-bad' : 'note-good'} role="status" transition:rise={{ duration: 140 }}>
		<p class="note-line">
			{#if !bad}<Icon name="check" size={20} stroke={2.6} />{/if}
			{msg.message}
		</p>
		{#if bad && msg.current}<p class="now">{msg.current}</p>{/if}
	</div>
{/snippet}

<div class="page-wrap page-col">
	<!-- The header lines up with the profile form (Availability fills the width). -->
	<div>
		<PageHeader
			title="My details"
			lede={availability
				? 'When you can serve. The leaders plan from your wishes and away days.'
				: 'Who you are to the team. Only signed-in Media Team members see it.'}
			status={availability && awayCount
				? `Away ${awayCount} ${awayCount === 1 ? 'Sunday' : 'Sundays'}`
				: undefined}
		>
			{#snippet tabs()}
				<Tabs
					items={viewTabs}
					current={availability ? '/my/details?view=availability' : '/my/details'}
					label="My details"
					phone="chips"
					tour="details-tabs"
				/>
			{/snippet}
		</PageHeader>
	</div>

	{#if !availability}
		{#if data.profile}
			<div data-tour="profile-cards">
				<ProfileCards
					profile={data.profile}
					errors={form?.form === 'about' && 'errors' in form ? form.errors : {}}
					sharingError={form?.form === 'sharing' && form.message !== 'Saved.' ? form.message : ''}
				>
					{#if data.under18}<OwnRecord view={data.under18} />{/if}
				</ProfileCards>
			</div>
		{:else if data.under18}
			<OwnRecord view={data.under18} />
		{/if}
		{#if data.actingDevices}
			<ChildDevices
				name={(page.data.acting ?? '').trim().split(/\s+/)[0] || 'Their'}
				linkId={data.actingDevices.id}
				devices={data.actingDevices.devices}
				action="?/signOutChild"
			/>
		{/if}
		{#if data.guardian && !data.under18}
			<GuardianCard children={data.guardian.children} asks={data.guardian.asks} />
		{/if}
	{:else}
		<div class="split-wrap">
			<div class="split">
				<div class="settings">
					<SettingsGroup
						id="away"
						tour="away-dates"
						title="Sundays I'm away"
						help="Mark the days you can't serve. On a day you already have a job, use &quot;I can't make it&quot; so the leaders find cover."
						state={awayCount ? `${awayCount} away` : 'None marked'}
					>
						{#if awayMsg}<div class="hint">{@render note(awayMsg)}</div>{/if}
						{#if awayRows.length}
							<ul class="ui-list">
								{#each awayRows as a (a.id)}
									<ListRow
										title={dayDate(a.date)}
										metaLines={2}
										meta={a.note ||
											(a.jobs ? `You're on ${a.jobs}` : a.away ? "You're away" : 'Free')}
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
												<form
													method="POST"
													action="?/away&view=availability"
													use:busyEnhance={awayEnhance(a, !a.away)}
												>
													<input type="hidden" name="id" value={a.id} />
													<input type="hidden" name="away" value={a.away ? '0' : '1'} />
													{#if a.away}
														<Button
															variant="secondary"
															type="submit"
															icon="check"
															aria-pressed="true"
															aria-label="Away on {longDate(a.date)}. Tap if you're free after all"
															busy={awayBusy === a.id}
														>
															Away
														</Button>
													{:else}
														<Button
															variant="quiet"
															type="submit"
															aria-pressed="false"
															aria-label="Mark away on {longDate(a.date)}"
															busy={awayBusy === a.id}
															onclick={(e: MouseEvent) => ask(a, e)}
														>
															Mark away
														</Button>
													{/if}
												</form>
											{/if}
										{/snippet}
									</ListRow>
								{/each}
							</ul>
						{:else}
							<p class="hint">No Sundays on the rota yet.</p>
						{/if}
					</SettingsGroup>
				</div>

				<div class="settings">
					<SettingsGroup
						id="wishes"
						tour="my-wishes"
						title="My wishes"
						pad="body"
						help="How often and with whom you like to serve. These are wishes, not rules: the rota still fills every job first."
					>
						{#if !data.wishes}
							<EmptyState title="We couldn't find you on the Roster" icon="user">
								Ask a leader to check your name is there, then come back.
							</EmptyState>
						{:else}
							<form
								method="POST"
								action="?/wishes&view=availability"
								use:busyEnhance={{ busy: (b) => (saving = b), reset: false }}
							>
								<FormLayout>
									<div class="form-row">
										<Field
											label="Which service"
											id="services"
											name="services"
											type="select"
											options={[{ value: '', label: 'Not set' }, ...opts(data.choices.services)]}
											bind:value={services}
										/>
										<Field
											label="Most Sundays a month"
											id="max"
											name="maxPerMonth"
											type="select"
											options={[{ value: '', label: 'Not set' }, ...opts(data.choices.maxPerMonth)]}
											bind:value={maxPerMonth}
										/>
									</div>

									<fieldset class="set">
										<legend class="label">Sundays of the month I can't do</legend>
										<div class="chips">
											{#each data.choices.never as w (w)}
												<Field
													label={ordinal[w as keyof typeof ordinal]}
													id="never-{w}"
													type="checkbox"
													name="never"
													value={w}
													bind:checked={
														() => never.includes(w),
														(on) => (never = on ? [...never, w] : never.filter((x) => x !== w))
													}
												/>
											{/each}
										</div>
									</fieldset>

									<Field
										label="Not two Sundays in a row, please"
										id="notrunning"
										type="checkbox"
										name="notRunning"
										value="Yes"
										bind:checked={notRunning}
									/>

									<Field
										label="I like serving with"
										id="with"
										name="with"
										list="rota-names"
										autocomplete="off"
										hint="Rota names, with commas between them."
										bind:value={withWho}
									/>
									<Field
										label="Please not with"
										id="notwith"
										name="notWith"
										list="rota-names"
										autocomplete="off"
										hint="Only the leaders see this."
										bind:value={notWith}
									/>
									<datalist id="rota-names">
										{#each data.others as n (n)}<option value={n}></option>{/each}
									</datalist>

									<div class="form-row">
										<Field
											label="Favourite job"
											id="fav"
											name="fav"
											type="select"
											options={[{ value: '', label: 'No favourite' }, ...opts(data.choices.fav)]}
											bind:value={fav}
										/>
										<Field
											label="Best way to reach you"
											id="best"
											name="best"
											type="select"
											options={[{ value: '', label: 'Not set' }, ...opts(data.choices.contact)]}
											bind:value={best}
										/>
									</div>

									{#if wishMsg}{@render note(wishMsg)}{/if}
									{#snippet actions()}
										<Button type="submit" size="lg" busy={saving}>Save my wishes</Button>
									{/snippet}
								</FormLayout>
							</form>
						{/if}
					</SettingsGroup>
				</div>

				<div class="settings">
					<SettingsGroup
						id="learning"
						title="My learning"
						help="Where you are on each job's path."
						state={data.learning.length === 1 ? '1 job' : `${data.learning.length} jobs`}
					>
						<ul class="ui-list">
							{#each data.learning as l (l.job)}
								<ListRow
									title={l.label}
									meta="{l.level || 'Not started'}{l.total
										? `, ${l.done} of ${l.total} steps`
										: ''}"
									href="/my/learn/paths?job={l.job}"
								/>
							{/each}
						</ul>
					</SettingsGroup>
				</div>

				<!-- Moved here from My Sundays (ACADEMY-PLAN phase 5): your dates and your calendar. -->
				<div class="settings">
					<SettingsGroup
						id="dates"
						tour="details-dates"
						title="Dates and calendar"
						help="Your away days, check-in and a calendar feed of your Sundays."
					>
						<ul class="ui-list">
							<!-- Only where that page does more than "Sundays I'm away" above. -->
							{#if data.awayHub || data.formsInApp}
								<ListRow
									title="When I can't serve"
									meta={data.awayHub
										? 'A longer stretch, or weeks you never serve'
										: 'Mark many Sundays at once'}
									href="/my/availability"
								/>
							{/if}
							{#if data.formsInApp}
								<ListRow
									title="Check in"
									meta="Your service, how often, days away"
									href="/my/check-in"
								/>
							{/if}
							<ListRow
								title="My Sundays in my calendar"
								meta="Subscribe, or add the next Sunday"
								href="/my/calendar"
							/>
						</ul>
					</SettingsGroup>
				</div>
			</div>
		</div>
	{/if}
</div>

<Sheet bind:open={askOpen} title="Away that Sunday?">
	{#if asking}
		{@const a = asking}
		<div class="stack">
			<p class="ask-date">{longDate(a.date)}</p>
			<p class="hint">
				The leaders will see you're away and won't put you on. You can change it back here any time.
			</p>
			<form
				method="POST"
				action="?/away&view=availability"
				class="stack"
				use:busyEnhance={awayEnhance(a, true)}
			>
				<input type="hidden" name="id" value={a.id} />
				<input type="hidden" name="away" value="1" />
				<Button type="submit" size="lg" full busy={awayBusy === a.id}>
					Yes, I'm away that day
				</Button>
				<Button variant="quiet" full onclick={() => (askOpen = false)}>Not now</Button>
			</form>
		</div>
	{/if}
</Sheet>

<style>
	.hint {
		margin: 0;
		padding: var(--s-3) var(--s-5);
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-6);
	}
	.set {
		border: 0;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	.ask-date {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
	}
</style>
