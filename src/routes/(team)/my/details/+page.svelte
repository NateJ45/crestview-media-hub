<script lang="ts">
	// My details: wishes (how often, which service, who with) and away dates. Both save to
	// the rota Sheet; a refusal shows what the Sheet says now.
	import { enhance } from '$app/forms';
	import { longDate } from '#lib/team.js';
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

	const wishMsg = $derived(form?.form === 'wishes' ? form : null);
	const awayMsg = $derived(form?.form === 'away' ? form : null);
	const ordinal = {
		'1st': 'First',
		'2nd': 'Second',
		'3rd': 'Third',
		'4th': 'Fourth',
		'5th': 'Fifth'
	};
</script>

<svelte:head><title>My details · Crestview Media Team</title></svelte:head>

<section class="t-band">
	<div class="t-band-in">
		<h1>My details</h1>
		<p>
			How often you'd like to serve, and the Sundays you're away. The coordinators plan from this.
		</p>
	</div>
</section>

<div class="page-wrap">
	<div class="t-grid">
		<section class="t-card" aria-labelledby="w-h">
			<div class="t-head"><h2 id="w-h">My wishes</h2></div>
			{#if !data.wishes}
				<p class="t-empty">We couldn't find you on the Roster. Ask a coordinator to check it.</p>
			{:else}
				<form
					method="POST"
					action="?/wishes"
					class="t-body form"
					use:enhance={() => {
						saving = true;
						return async ({ update }) => {
							await update({ reset: false });
							saving = false;
						};
					}}
				>
					<div class="field">
						<label class="lab" for="services">Which service</label>
						<select id="services" name="services" bind:value={services}>
							<option value="">Not set</option>
							{#each data.choices.services as o (o)}<option value={o}>{o}</option>{/each}
						</select>
					</div>
					<div class="two">
						<div class="field">
							<label class="lab" for="max">Most Sundays a month</label>
							<select id="max" name="maxPerMonth" bind:value={maxPerMonth}>
								<option value="">Not set</option>
								{#each data.choices.maxPerMonth as o (o)}<option value={o}>{o}</option>{/each}
							</select>
						</div>
						<div class="field">
							<label class="lab" for="best">Best way to reach you</label>
							<select id="best" name="best" bind:value={best}>
								<option value="">Not set</option>
								{#each data.choices.contact as o (o)}<option value={o}>{o}</option>{/each}
							</select>
						</div>
					</div>

					<fieldset class="field">
						<legend class="lab">Sundays of the month I can't do</legend>
						<div class="checks">
							{#each data.choices.never as w (w)}
								<label class="check">
									<input type="checkbox" name="never" value={w} bind:group={never} />
									<span>{ordinal[w as keyof typeof ordinal]}</span>
								</label>
							{/each}
						</div>
					</fieldset>

					<label class="check wide">
						<input type="checkbox" name="notRunning" value="Yes" bind:checked={notRunning} />
						<span>Not two Sundays in a row, please</span>
					</label>

					<div class="two">
						<div class="field">
							<label class="lab" for="with">I like serving with</label>
							<input
								class="text"
								id="with"
								name="with"
								list="rota-names"
								bind:value={withWho}
								autocomplete="off"
							/>
						</div>
						<div class="field">
							<label class="lab" for="notwith">Please not with</label>
							<input
								class="text"
								id="notwith"
								name="notWith"
								list="rota-names"
								bind:value={notWith}
								autocomplete="off"
							/>
						</div>
					</div>
					<p class="t-quiet hint">Rota names, with commas between them.</p>
					<datalist id="rota-names">
						{#each data.others as n (n)}<option value={n}></option>{/each}
					</datalist>

					<div class="field">
						<label class="lab" for="fav">Favourite job</label>
						<select id="fav" name="fav" bind:value={fav}>
							<option value="">No favourite</option>
							{#each data.choices.fav as o (o)}<option value={o}>{o}</option>{/each}
						</select>
					</div>

					{#if wishMsg}
						<div class={'current' in wishMsg ? 'note-bad' : 'note-good'} role="status">
							<p>{wishMsg.message}</p>
							{#if 'current' in wishMsg && wishMsg.current}<p class="now">{wishMsg.current}</p>{/if}
						</div>
					{/if}
					<button class="tap btn-main" type="submit" disabled={saving}>
						{saving ? 'Saving...' : 'Save my wishes'}
					</button>
					<p class="t-quiet">These are wishes, not rules: the rota still fills every job first.</p>
				</form>
			{/if}
		</section>

		<section class="t-card" aria-labelledby="away-h" id="away">
			<div class="t-head"><h2 id="away-h">Sundays I'm away</h2></div>
			<p class="t-quiet intro">
				Tick the days you can't serve. On a day you already have a job, use "I can't make it" so the
				coordinators find cover.
			</p>
			{#if awayMsg}
				<div class="msg">
					<div class={'current' in awayMsg ? 'note-bad' : 'note-good'} role="status">
						<p>{awayMsg.message}</p>
						{#if 'current' in awayMsg && awayMsg.current}<p class="now">{awayMsg.current}</p>{/if}
					</div>
				</div>
			{/if}
			<ul class="t-list">
				{#each awayRows as a (a.id)}
					<li>
						<span class="t-grow">
							<span class="t-title">{longDate(a.date)}</span>
							<span class="t-quiet">
								{a.note || (a.jobs ? `You're on ${a.jobs}` : a.away ? "You're away" : 'Free')}
							</span>
						</span>
						{#if a.jobs && !a.away}
							<a class="tap btn-small sec" href="/my/cant-make-it?id={encodeURIComponent(a.id)}">
								Can't go
							</a>
						{:else}
							<form
								method="POST"
								action="?/away"
								use:enhance={() => {
									awayBusy = a.id;
									const want = !a.away;
									return async ({ result, update }) => {
										if (result.type === 'success') pendingAway = { ...pendingAway, [a.id]: want };
										await update({ reset: false });
										awayBusy = null;
									};
								}}
							>
								<input type="hidden" name="id" value={a.id} />
								<input type="hidden" name="away" value={a.away ? '0' : '1'} />
								<button
									class="tap btn-small"
									class:sec={!a.away}
									type="submit"
									aria-pressed={a.away}
									aria-label="{a.away ? 'Away' : 'Mark away'} on {longDate(a.date)}"
									disabled={awayBusy === a.id}
								>
									{awayBusy === a.id ? 'Saving...' : a.away ? 'Away' : 'Mark away'}
								</button>
							</form>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	</div>
</div>

<style>
	.form {
		gap: 18px;
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	.lab {
		font-size: 18px;
		font-weight: 700;
		padding: 0;
	}
	.two {
		display: grid;
		gap: 18px;
	}
	@media (min-width: 640px) {
		.two {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	select,
	.text {
		width: 100%;
		min-height: 56px;
		padding: 0 14px;
		border: 2px solid var(--ink3);
		border-radius: 12px;
		background: var(--bg);
		color: var(--ink);
		font: inherit;
		font-size: 18px;
	}
	select:focus-visible,
	.text:focus-visible,
	.check input:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.checks {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.check {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		min-height: 48px;
		padding: 0 14px;
		border-radius: 12px;
		box-shadow: inset 0 0 0 2px var(--ln2);
		font-size: 18px;
		cursor: pointer;
	}
	.check.wide {
		align-self: flex-start;
	}
	.check input {
		width: 24px;
		height: 24px;
		accent-color: var(--acc);
		margin: 0;
	}
	.hint {
		margin-top: -10px;
	}
	.intro {
		padding: 14px 18px 0;
		line-height: 1.45;
	}
	.msg {
		padding: 14px 18px 0;
	}
	.now {
		margin-top: 6px;
		font-weight: 400;
	}
	.btn-small[aria-pressed='true'] {
		background: var(--warnbg);
		color: var(--warn);
		box-shadow: inset 0 0 0 2px var(--warn);
	}
	.btn-small:disabled {
		opacity: 0.6;
	}
</style>
