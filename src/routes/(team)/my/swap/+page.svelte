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
		Hidden,
		PageHeader
	} from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import RowList from '#lib/components/team/RowList.svelte';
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
		<ChipRow label="Which of your Sundays" tour="swap-sundays">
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
		<div class="s-8 m-12 stack">
			{#if !day}
				<Card pad="lg" label="Nothing to swap">
					<EmptyState title="You have no upcoming jobs to swap" icon="calendar">
						When you are next on the rota, you can offer that job here.
					</EmptyState>
				</Card>
			{:else}
				{#each data.jobs as j (data.id + j.slot)}
					{@const nobody = !j.partners.some((p) => p.seats.length)}
					<Card
						tour={j === data.jobs[0] ? 'swap-people' : undefined}
						title="{j.words}, {longDate(day.date)}"
						sem="cover"
						pad="flush"
					>
						{#if j.offered}
							<RowList>
								<li class="fine cluster">
									<Icon name="check" size={18} /> This job is already offered. See "Your swaps".
								</li>
							</RowList>
						{:else if j.partners.length === 0}
							<RowList>
								<li class="fine">Nobody else is trained for this job and free that day.</li>
							</RowList>
						{:else}
							<RowList label="Who could take {j.words}">
								{#each j.partners as p (p.name)}
									<li>
										<span class="cluster">
											<strong>{p.name}</strong>
											<Badge tone={p.level === 'Trained' ? 'ok' : 'info'} dot>
												{p.level === 'Trained' ? 'Trained' : 'Learning'}
											</Badge>
										</span>
										{#if p.seats.length}
											<form
												method="POST"
												action="?id={encodeURIComponent(data.id)}&/offer"
												use:busyEnhance={watch(j.slot + p.name)}
												class="cluster"
											>
												<Hidden fields={{ id: data.id, slot: j.slot, asked: p.name }} />
												<span class="fine">Ask to trade for</span>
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
											<span class="fine">Nothing of theirs you could take in return.</span>
										{/if}
									</li>
								{/each}
							</RowList>
							{#if !nobody}
								<RowList>
									<li>
										<form
											class="cluster"
											method="POST"
											action="?id={encodeURIComponent(data.id)}&/offer"
											use:busyEnhance={watch(j.slot)}
										>
											<Hidden fields={{ id: data.id, slot: j.slot }} />
											<Button type="submit" icon="team" busy={busy === j.slot}>
												Post to everyone trained
											</Button>
											<span class="fine">The first to say yes picks which Sunday you take.</span>
										</form>
									</li>
								</RowList>
							{/if}
						{/if}
					</Card>
				{/each}
			{/if}
		</div>

		<div class="s-4 m-12 stack" data-tour="swap-mine">
			<Card
				title="Offered to you"
				sem="cover"
				figure={data.offers.length || undefined}
				pad={data.offers.length ? 'flush' : 'line'}
			>
				{#if data.offers.length === 0}
					<p class="fine">Nobody has asked you to swap.</p>
				{:else}
					<RowList>
						{#each data.offers as o (o.id)}
							<li animate:listFlip in:appear out:leave>
								<strong>
									{o.from}: {o.job}, {shortDate(o.date)}
								</strong>
								<form method="POST" action="?/answer" class="cluster" use:busyEnhance={watch(o.id)}>
									<Hidden fields={{ swap: o.id }} />
									<span class="fine">You give</span>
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
					</RowList>
				{/if}
			</Card>

			<Card title="Your swaps" sem="cover" pad={data.mine.length ? 'flush' : 'line'}>
				{#if data.mine.length === 0}
					<p class="fine">Nothing offered yet.</p>
				{:else}
					<RowList>
						{#each data.mine as m (m.id)}
							<li animate:listFlip in:appear out:leave>
								<strong>{m.words}{m.status === 'open' ? `, ${shortDate(m.date)}` : ''}</strong>
								<span class="cluster">
									<Badge tone={STATUS[m.status][1]} dot>{STATUS[m.status][0]}</Badge>
									{#if m.canWithdraw}
										<form method="POST" action="?/withdraw" use:busyEnhance={{ toast: true }}>
											<Hidden fields={{ swap: m.id }} />
											<Button type="submit" size="sm" variant="quiet">Take it back</Button>
										</form>
									{/if}
								</span>
							</li>
						{/each}
					</RowList>
				{/if}
			</Card>
		</div>
	</div>
</div>
