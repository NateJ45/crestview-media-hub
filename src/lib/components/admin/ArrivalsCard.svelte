<script lang="ts">
	// "Here at the booth" on the coordinators' Today (docs/SWITCH.md "I'm here"): who has tapped
	// "I'm here" for the service day, with the time, and who has not yet. Read only. "Not here
	// yet" is a calm neutral state, never red: someone may simply not have reached the booth.
	import { SLOT_INFO } from '#lib/admin-info.js';
	import { CHURCH_TZ } from '#lib/service-status.js';
	import { Card, Ring, StatusMark } from '#lib/components/ui/index.js';
	import type { ArrivalBoard } from '#lib/server/arrivals.js';

	let {
		board,
		day,
		class: extra = ''
	}: { board: ArrivalBoard; day: string; class?: string } = $props();

	const fmt = new Intl.DateTimeFormat('en-US', {
		timeZone: CHURCH_TZ,
		hour: 'numeric',
		minute: '2-digit'
	});
	const jobs = (slots: ArrivalBoard['notYet'][number]['slots']) =>
		[...new Set(slots.map((k) => SLOT_INFO[k].job))].join(', ');
</script>

<Card
	class={extra}
	sem="confirm"
	title="Here at the booth"
	titleId="here"
	figure="{board.checkedIn} of {board.expected}"
	figureTone={board.expected > 0 && board.checkedIn === board.expected ? 'ok' : 'default'}
	pad="flush"
>
	<div class="top">
		<Ring
			value={board.checkedIn}
			max={board.expected}
			label="People who have checked in at the booth"
			unit="here"
			size={64}
		/>
		<p class="day">{day}. People tap "I'm here" on My Schedule or with the booth code.</p>
	</div>
	<dl>
		<div class="row">
			<dt>
				<StatusMark>Here <strong>{board.here.length}</strong></StatusMark>
			</dt>
			<dd>
				{#if board.here.length}
					<ul>
						{#each board.here as p (p.person)}
							<li>
								{p.person}
								<span class="job">
									{fmt.format(new Date(p.at))}{p.standby
										? ', standby'
										: p.slots.length
											? `, ${jobs(p.slots)}`
											: ''}
								</span>
							</li>
						{/each}
					</ul>
				{:else}
					<span class="none">Nobody yet.</span>
				{/if}
			</dd>
		</div>
		<div class="row">
			<dt>
				<StatusMark tone="neutral">Not here yet <strong>{board.notYet.length}</strong></StatusMark>
			</dt>
			<dd>
				{#if board.notYet.length}
					<ul>
						{#each board.notYet as p (p.person)}
							<li>{p.person} <span class="job">{jobs(p.slots)}</span></li>
						{/each}
					</ul>
				{:else}
					<span class="none">Everyone is here.</span>
				{/if}
			</dd>
		</div>
	</dl>
</Card>

<style>
	.top {
		display: flex;
		align-items: center;
		gap: var(--s-4);
		padding: var(--s-3) var(--s-5) 0;
	}
	.day {
		margin: 0;
		color: var(--ink2);
	}
	dl {
		margin: 0;
		padding: var(--s-2) var(--s-5) var(--s-4);
	}
	.row {
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
		padding-block: var(--s-2);
	}
	.row + .row {
		border-top: 1px solid var(--ln);
	}
	dd {
		margin: 0;
		padding-left: calc(var(--s-4) + var(--s-2));
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-h) var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.job,
	.none {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
</style>
