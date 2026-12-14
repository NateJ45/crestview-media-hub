<script lang="ts">
	import { jobName } from '#lib/catalog.js';
	// My details, two views. Profile: picture, about me and what teammates see, one Save. Availability: away
	// count (marked on When I can't serve, the one away screen), wishes (how often, which service,
	// who with) and the dates links. A refusal shows what the rota says now.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import Icon from '#lib/components/Icon.svelte';
	import {
		Button,
		Card,
		EmptyState,
		Field,
		FormLayout,
		ListRow,
		PageHeader,
		Tabs
	} from '#lib/components/ui/index.js';
	import { page } from '$app/state';
	import { rise } from '#lib/motion.js';
	import ProfileCards from '#lib/components/profile/ProfileCards.svelte';
	import SettingsGroup from '#lib/components/ui/SettingsGroup.svelte';
	import OwnRecord from '#lib/components/minors/OwnRecord.svelte';
	import GuardianCard from '#lib/components/team/GuardianCard.svelte';
	import ChildDevices from '#lib/components/team/ChildDevices.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	// Two views of one page: who I am to the team (one Save), and when I can serve.
	// Off the rota there is only the profile: no Sundays to be away from (flow audit 2026-12-11).
	const availability = $derived(
		data.onRota && page.url.searchParams.get('view') === 'availability'
	);
	const viewTabs = [
		{ href: '/my/details', label: 'Profile' },
		{ href: '/my/details?view=availability', label: 'Availability' }
	];
	const opts = (a: string[]) => a.map((v) => ({ value: v, label: v }));

	// Form fields start from the rota's values and stay as typed (bind:, not value=).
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
	// The count only: away days are marked on When I can't serve (flow audit 8, one away screen).
	const awayCount = $derived(data.away.filter((a) => a.away).length);

	const wishMsg = $derived(form?.form === 'wishes' ? form : null);
	const ordinal = {
		'1st': 'First',
		'2nd': 'Second',
		'3rd': 'Third',
		'4th': 'Fourth',
		'5th': 'Fifth'
	};
</script>

<svelte:head><title>My details · Crestview Media &amp; Worship</title></svelte:head>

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
				: 'Who you are to the team. Only signed-in team members see it.'}
			status={availability && awayCount
				? `Away ${awayCount} ${awayCount === 1 ? 'Sunday' : 'Sundays'}`
				: undefined}
		>
			{#snippet tabs()}
				{#if data.onRota}
					<Tabs
						items={viewTabs}
						current={availability ? '/my/details?view=availability' : '/my/details'}
						label="My details"
						phone="chips"
						tour="details-tabs"
					/>
				{/if}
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
											options={[
												{ value: '', label: 'No favourite' },
												...data.choices.fav.map((v) => ({ value: v, label: jobName(v) }))
											]}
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
							<ListRow
								title="When I can't serve"
								meta={awayCount
									? `Away ${awayCount} ${awayCount === 1 ? 'Sunday' : 'Sundays'}. Change it here`
									: "Tap the Sundays you can't do, or a longer stretch"}
								href="/my/availability"
							/>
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

<style>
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
</style>
