<script lang="ts">
	// The help door's second half, under the panic cards (2026-12-05 polish, after the support
	// pages of banking and travel apps: topics on one side, "report it" and your open cases on
	// the other). Three cards in a row from 1280px: "Look it up" (the troubleshooting guides
	// for your jobs), "Report it" (one clear action, for afterwards) and "Your reports" (only
	// through myReports, the route's data: the person's own, calm words, never red). On a
	// phone they stack in that order.
	import { Button, Card, ListRow, StatusChip } from '../ui/index.js';
	import { FAULT_STATE_WORDS, type FaultState } from '#lib/faults.js';
	import { CHURCH_TZ } from '#lib/service-status.js';
	import { TROUBLESHOOTING_HREF } from '#lib/team-morning.js';
	import { sem } from '#lib/semantics.js';
	import type { MyReport } from '#lib/server/my-faults.js';

	type Fix = { title: string; href: string };
	type Report = MyReport;
	let { fixes, reports, problemHref }: { fixes: Fix[]; reports: Report[]; problemHref: string } =
		$props();

	const stateTone: Record<FaultState, 'neutral' | 'info'> = {
		new: 'neutral',
		looking: 'info',
		fixed: 'neutral'
	};
	const sentOn = (iso: string) =>
		new Date(iso).toLocaleDateString('en-US', {
			weekday: 'short',
			month: 'short',
			day: 'numeric',
			timeZone: CHURCH_TZ
		});
</script>

<div class="dash">
	<Card class="s-4 m-12" tour="help-guides" sem="guides" title="Look it up" pad="flush">
		<ul class="ui-list">
			{#each fixes as f (f.href)}
				<ListRow title={f.title} href={f.href} sem="act-guide" />
			{/each}
			<ListRow
				title="Every troubleshooting guide"
				meta="Sound, slides, stream, cameras"
				href={TROUBLESHOOTING_HREF}
				sem="guides"
			/>
		</ul>
	</Card>

	<Card class="s-4 m-6" tour="help-report" sem="act-report" title="Report it">
		<p class="say">
			After the service, {problemHref ? 'tell the leaders' : 'find a leader and say'} what the cards and
			guides did not fix.
		</p>
		{#if problemHref}
			<Button
				href={problemHref}
				variant="secondary"
				icon={sem('act-report').icon}
				iconEnd="arrow-right"
			>
				Report a problem from Sunday
			</Button>
		{/if}
	</Card>
	<Card
		class="s-4 m-6"
		title="Your reports"
		figure={reports.length ? 'last 30 days' : undefined}
		pad="flush"
	>
		{#if reports.length}
			<ul class="ui-list">
				{#each reports as r (r.id)}
					<ListRow title={r.what} facts={[r.gear, sentOn(r.sentAt)]} metaLines={2}>
						{#snippet trailing()}
							<StatusChip
								label={FAULT_STATE_WORDS[r.state]}
								tone={stateTone[r.state]}
								icon={r.state === 'fixed' ? 'check' : undefined}
							/>
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		{:else}
			<p class="none">Nothing reported in the last 30 days.</p>
		{/if}
	</Card>
</div>

<style>
	.say {
		margin: 0 0 var(--s-3);
		color: var(--ink2);
	}
	.none {
		margin: 0;
		padding: var(--s-3) var(--s-4);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
