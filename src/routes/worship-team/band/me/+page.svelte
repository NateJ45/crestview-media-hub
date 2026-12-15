<script lang="ts">
	import { serviceName } from '#lib/catalog.js';
	// Me: availability, away dates and the quarterly check-in. One Save per card; nothing writes on a
	// keystroke. "Check-in due" is a calm note, never red.
	import { enhance } from '$app/forms';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Overlay } from '#lib/forms/overlay.svelte.js';
	import { Button, Card, EmptyState, Field, Hidden, PageHeader } from '#lib/components/ui/index.js';
	import BandPage from '#lib/components/band/BandPage.svelte';
	import BandTabs from '#lib/components/band/BandTabs.svelte';
	import PanicCards from '#lib/components/panic/PanicCards.svelte';
	import { bandHelpDeck } from '#lib/band-help.js';
	import { StatusChip } from '#lib/components/ui/index.js';
	import { fmtDay } from '#lib/admin-format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const help = bandHelpDeck();
	// A Sunday marked or unmarked, and an away date taken off, show at once (DESIGN.md "Saves
	// that show at once"): both write D1 only.
	const marked = new Overlay<boolean>();
	const takenOff = new Overlay<boolean>();
	// Nothing is logged from a band help card: the last step says who to tell.
	const told = async () => ({
		ok: true,
		message: 'Thank you. Tell the worship leader if it is still not right.'
	});
	const maxes = [
		{ value: '', label: 'No limit' },
		...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => ({ value: n, label: n }))
	];
</script>

<svelte:head><title>Band · Me · Crestview Media &amp; Worship</title></svelte:head>

<BandPage>
	<PageHeader title="Band" />
	<BandTabs />
	{#if form?.message}<p class="adm-meta" role="status">{form.message}</p>{/if}

	{#if !data.onBand}
		<EmptyState title="You are not on the band rota" icon="team">
			The worship leader adds band people. These answers open up once you are on.
		</EmptyState>
	{:else}
		<div class="band-form-col">
			<Card title="How often">
				<form method="POST" action="?/prefs" use:enhance class="stack">
					<Field
						type="select"
						id="me-max"
						name="maxPerMonth"
						label="Most Sundays a month"
						value={data.me?.maxPerMonth ?? ''}
						options={maxes}
					/>
					<Field
						id="me-services"
						name="services"
						label="Which services"
						hint="For example: {serviceName('Contemporary')} only."
						value={data.me?.services ?? ''}
						max={30}
					/>
					<Field
						type="textarea"
						id="me-note"
						name="note"
						label="Anything else"
						value={data.me?.note ?? ''}
						max={200}
					/>
					<Button type="submit">Save</Button>
				</form>
			</Card>

			<Card title="Sundays I can't make">
				<p class="band-note">
					Mark a Sunday ahead of time. The worship leader sees it when planning.
				</p>
				<ul class="band-list">
					{#each data.sundays as d (d.date)}
						<li>
							<span>{fmtDay(d.date)}</span>
							{#if d.state === 'stretch'}
								<StatusChip state="state-check" label="Away, in the dates below" />
							{:else}
								{@const isAway = marked.shown(d.date, d.state === 'marked')}
								<form
									method="POST"
									action="?/sunday"
									use:busyEnhance={marked.enhance(d.date, !isAway)}
									class="cluster tight"
								>
									<Hidden fields={{ date: d.date, away: isAway ? 'no' : 'yes' }} />
									{#if isAway}
										<StatusChip state="state-check" label="Can't make it" />
										<Button type="submit" variant="quiet" size="sm">
											I can make it
											<span class="visually-hidden"> on {fmtDay(d.date)}</span>
										</Button>
									{:else}
										<Button type="submit" variant="secondary" size="sm">
											I can't make it
											<span class="visually-hidden"> on {fmtDay(d.date)}</span>
										</Button>
									{/if}
								</form>
							{/if}
						</li>
					{/each}
				</ul>
			</Card>

			<Card title="Away dates">
				{#if data.away.length}
					<ul class="band-list">
						{#each data.away as a (a.id)}
							<li hidden={takenOff.shown(String(a.id), false)}>
								<span>
									{a.from ? fmtDay(a.from) : ''}{a.to && a.to !== a.from
										? ` to ${fmtDay(a.to)}`
										: ''}
								</span>
								<form
									method="POST"
									action="?/back"
									use:busyEnhance={takenOff.enhance(String(a.id), true)}
								>
									<Hidden fields={{ id: String(a.id) }} />
									<Button type="submit" variant="quiet" size="sm">Take off</Button>
								</form>
							</li>
						{/each}
					</ul>
				{/if}
				<form method="POST" action="?/away" use:enhance class="stack">
					<Field type="date" id="me-from" name="from" label="First day away" min={data.today} />
					<Field
						type="date"
						id="me-to"
						name="to"
						label="Last day away"
						hint="Leave blank for one day."
						min={data.today}
					/>
					<Button type="submit" variant="secondary">Add</Button>
				</form>
			</Card>

			<Card title="Quarterly check-in">
				<p class="band-note">
					{data.lastCheckIn ? `Last sent ${fmtDay(data.lastCheckIn)}.` : 'Not sent yet.'}
					{data.checkInDue ? ' A new one is due now.' : ''}
				</p>
				<form method="POST" action="?/checkin" use:enhance class="stack">
					<Field
						type="select"
						id="ci-max"
						name="maxPerMonth"
						label="Most Sundays a month, from now"
						value={data.me?.maxPerMonth ?? ''}
						options={maxes}
					/>
					<Field
						id="ci-services"
						name="services"
						label="Which services"
						value={data.me?.services ?? ''}
						max={120}
					/>
					<fieldset class="band-wants">
						<legend>Would you like to try</legend>
						{#each data.positions as p (p.id)}
							<Field
								type="checkbox"
								id={`want-${p.id}`}
								name="wants"
								value={p.name}
								label={p.name}
							/>
						{/each}
					</fieldset>
					<Field
						type="textarea"
						id="ci-note"
						name="note"
						label="Anything to tell the worship leader"
						max={500}
					/>
					<Button type="submit">Send check-in</Button>
				</form>
			</Card>
		</div>
	{/if}

	<Card title={data.path.title}>
		<ol class="band-list" data-tour="band-how">
			{#each data.path.steps as step, i (i)}
				<li>
					<span>
						{i + 1}.
						{#if step.href}<a href={step.href}>{step.title}</a>{:else}{step.title}{/if}
					</span>
				</li>
			{/each}
		</ol>
	</Card>

	<Card title="Something not right?">
		<PanicCards deck={help} report={told} />
	</Card>
</BandPage>
