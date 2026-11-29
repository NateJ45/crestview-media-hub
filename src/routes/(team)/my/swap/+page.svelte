<script lang="ts">
	// Offer a swap: pick one of your Sundays, see who could take the job and what they are down
	// for, then ask one person to trade a date or post it to everyone trained. Beside it, swaps
	// offered to you and your own. Nothing changes on the rota until a coordinator approves.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { appear, leave, listFlip } from '#lib/motion.js';
	import { dayDate, longDate, shortDate } from '#lib/team.js';
	import {
		Badge,
		Button,
		Card,
		Chip,
		ChipRow,
		EmptyState,
		PageHeader
	} from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import type { SwapStatus } from '#lib/swaps.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let busy = $state('');
	const watch = (key: string) => ({
		toast: true,
		busy: (b: boolean) => (busy = b ? key : '')
	});

	type Tone = 'info' | 'ok' | 'warn' | 'neutral';
	const STATUS: Record<SwapStatus, [string, Tone]> = {
		open: ['Waiting for an answer', 'info'],
		agreed: ['Waiting for a coordinator', 'info'],
		approving: ['Being approved', 'info'],
		done: ['Swapped', 'ok'],
		declined: ['Not this time', 'neutral'],
		withdrawn: ['Taken back', 'neutral'],
		refused: ['Rota kept as it was', 'neutral'],
		expired: ['Lapsed', 'neutral'],
		stale: ['Rota had changed', 'warn'],
		half: ['Ask a coordinator', 'warn']
	};
	const day = $derived(data.days.find((d) => d.id === data.id));
</script>

<svelte:head><title>Swap a Sunday · Crestview Media Team</title></svelte:head>

<div class="page-wrap">
	<PageHeader
		title="Swap a Sunday"
		lede="Trade a job with someone. The rota changes only when a coordinator approves."
		back={{ href: '/my', label: 'My Sundays' }}
	/>

	{#if data.days.length > 1}
		<ChipRow label="Which of your Sundays">
			{#each data.days as d (d.id)}
				<Chip
					label={dayDate(d.date)}
					icon="calendar"
					selected={d.id === data.id}
					href="/my/swap?id={encodeURIComponent(d.id)}"
					replace
				/>
			{/each}
		</ChipRow>
	{/if}

	<div class="dash">
		<div class="s-8 m-12 col">
			{#if !day}
				<Card pad="lg" label="Nothing to swap">
					<EmptyState title="You have no upcoming jobs to swap" icon="calendar">
						When you are next on the rota, you can offer that job here.
					</EmptyState>
				</Card>
			{:else}
				{#each data.jobs as j (data.id + j.slot)}
					{@const nobody = !j.partners.some((p) => p.seats.length)}
					<Card title="{j.words}, {longDate(day.date)}" sem="cover" pad="flush">
						{#if j.offered}
							<p class="note">
								<Icon name="check" size={18} /> This job is already offered. See "Your swaps".
							</p>
						{:else if j.partners.length === 0}
							<p class="note">Nobody else is trained for this job and free that day.</p>
						{:else}
							<ul class="people" aria-label="Who could take {j.words}">
								{#each j.partners as p (p.name)}
									<li>
										<span class="who">
											<strong>{p.name}</strong>
											<Badge tone={p.level === 'Trained' ? 'ok' : 'info'} dot>
												{p.level === 'Trained' ? 'Trained' : 'Learning'}
											</Badge>
										</span>
										{#if p.seats.length}
											<form
												method="POST"
												action="?/offer"
												use:busyEnhance={watch(j.slot + p.name)}
												class="seats"
											>
												<input type="hidden" name="id" value={data.id} />
												<input type="hidden" name="slot" value={j.slot} />
												<input type="hidden" name="asked" value={p.name} />
												<span class="lead-in">Ask to trade for</span>
												{#each p.seats.slice(0, 4) as s (s.serviceId + s.slot)}
													<Button
														type="submit"
														size="sm"
														variant="secondary"
														name="want"
														value="{s.serviceId}|{s.slot}"
														disabled={busy === j.slot + p.name}
														aria-label="Ask {p.name} to trade their {s.job} on {longDate(s.date)}"
													>
														{shortDate(s.date)}, {s.job}
													</Button>
												{/each}
											</form>
										{:else}
											<span class="none">Nothing of theirs you could take in return.</span>
										{/if}
									</li>
								{/each}
							</ul>
							{#if !nobody}
								<form class="open" method="POST" action="?/offer" use:busyEnhance={watch(j.slot)}>
									<input type="hidden" name="id" value={data.id} />
									<input type="hidden" name="slot" value={j.slot} />
									<Button type="submit" icon="team" busy={busy === j.slot}>
										Post to everyone trained
									</Button>
									<span class="hint">The first to say yes picks which Sunday you take.</span>
								</form>
							{/if}
						{/if}
					</Card>
				{/each}
			{/if}
		</div>

		<div class="s-4 m-12 col">
			<Card
				title="Offered to you"
				sem="cover"
				figure={data.offers.length || undefined}
				pad={data.offers.length ? 'flush' : 'line'}
			>
				{#if data.offers.length === 0}
					<p class="empty">Nobody has asked you to swap.</p>
				{:else}
					<ul class="people">
						{#each data.offers as o (o.id)}
							<li animate:listFlip in:appear out:leave>
								<strong>
									{o.from}: {o.job}, {shortDate(o.date)}
								</strong>
								<form method="POST" action="?/answer" class="seats" use:busyEnhance={watch(o.id)}>
									<input type="hidden" name="swap" value={o.id} />
									<span class="lead-in">You give</span>
									{#each o.seats as s (s.serviceId + s.slot)}
										<Button
											type="submit"
											size="sm"
											name="want"
											value="{s.serviceId}|{s.slot}"
											disabled={busy === o.id}
										>
											Yes: {shortDate(s.date)}, {s.job}
										</Button>
									{/each}
									<Button
										type="submit"
										size="sm"
										variant="quiet"
										name="answer"
										value="no"
										disabled={busy === o.id}
									>
										{o.asked ? 'No' : 'Not for me'}
									</Button>
								</form>
							</li>
						{/each}
					</ul>
				{/if}
			</Card>

			<Card title="Your swaps" sem="cover" pad={data.mine.length ? 'flush' : 'line'}>
				{#if data.mine.length === 0}
					<p class="empty">Nothing offered yet.</p>
				{:else}
					<ul class="people">
						{#each data.mine as m (m.id)}
							<li animate:listFlip in:appear out:leave>
								<strong>{m.words}{m.status === 'open' ? `, ${shortDate(m.date)}` : ''}</strong>
								<span class="who">
									<Badge tone={STATUS[m.status][1]} dot>{STATUS[m.status][0]}</Badge>
									{#if m.canWithdraw}
										<form method="POST" action="?/withdraw" use:busyEnhance={{ toast: true }}>
											<input type="hidden" name="swap" value={m.id} />
											<Button type="submit" size="sm" variant="quiet">Take it back</Button>
										</form>
									{/if}
								</span>
							</li>
						{/each}
					</ul>
				{/if}
			</Card>
		</div>
	</div>
</div>

<style>
	.col {
		display: flex;
		flex-direction: column;
		gap: var(--gutter, var(--s-4));
		min-width: 0;
	}
	.people {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.people > li {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		padding: var(--s-3) var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.people > li:first-child {
		border-top: 0;
	}
	.who,
	.seats,
	.open {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	.lead-in,
	.none,
	.hint,
	.empty,
	.note {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.empty {
		margin: 0;
	}
	.note {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		padding: var(--s-3) var(--s-4);
	}
	.open {
		padding: var(--s-3) var(--s-4);
		border-top: 1px solid var(--ln);
	}
	@media (min-width: 1100px) {
		.people > li .who {
			justify-content: flex-start;
		}
	}
</style>
