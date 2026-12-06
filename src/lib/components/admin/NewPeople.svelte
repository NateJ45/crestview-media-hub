<script lang="ts">
	// The coordinators' New people cards: the stage in a word and an icon, the first Sunday and
	// buddy, how far along their job paths, and their "How was it?". Cards fill the width.
	import Icon from '../Icon.svelte';
	import { Avatar, Button, Card, EmptyState, ProgressBar, StatusChip } from '../ui/index.js';
	import { feelWords } from '#lib/first-sunday.js';
	import { reveal } from '#lib/motion.js';
	import { contextMenu, linkMenu } from '../ui/context-menu.svelte.js';
	import { longDate } from '#lib/team.js';
	import type { NewPerson, NewStage } from '#lib/server/newcomer.js';

	let { people }: { people: NewPerson[] } = $props();

	type Tone = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	// Stage words, glyphs and hues come from semantics.ts: waiting stages are neutral (M23).
	const STAGES: Record<NewStage, string> = {
		'no-date': 'state-needs-day',
		'no-buddy': 'state-needs-buddy',
		planned: 'state-day-set',
		served: 'state-been-along'
	};
	const href = (name: string) => `/admin/people/${encodeURIComponent(name)}#first-sunday`;
</script>

{#if people.length === 0}
	<Card>
		<EmptyState title="Nobody new right now" icon="team">
			Add someone to the Roster tab in the Sheet and they appear here after the next sync.
		</EmptyState>
	</Card>
{:else}
	<ul class="grid" data-tour="new-people-list">
		{#each people as p, i (p.rota)}
			<li use:reveal={{ index: i }} use:contextMenu={() => linkMenu(p.rota, href(p.rota))}>
				<Card>
					<div class="top">
						<Avatar name={p.rota} size={40} />
						<h2>{p.rota}</h2>
						<StatusChip state={STAGES[p.stage]} />
					</div>
					<ul class="facts">
						<li>
							<Icon name="calendar" size={18} />
							{p.plan ? `${longDate(p.plan.date)}, ${p.plan.jobLabel}` : 'No first Sunday yet'}
						</li>
						<li>
							<Icon name="team" size={18} />
							{p.plan?.buddy ? `Buddy: ${p.plan.buddy}` : 'No buddy yet'}
						</li>
						<li>
							<Icon name={p.seen ? 'check' : 'clock'} size={18} />
							{p.seen ? 'Has opened the hub' : 'Not opened the hub yet'}
						</li>
						{#if p.served}
							<li>
								<Icon name="check" size={18} />Served {p.served}
								{p.served === 1 ? 'Sunday' : 'Sundays'}
							</li>
						{/if}
					</ul>
					{#each p.jobs as j (j.label)}
						<div>
							<ProgressBar
								value={j.done}
								max={j.total}
								label="{j.label} path"
								tone={j.tone as Tone}
							/>
						</div>
					{/each}
					{#if p.how}
						<div class="how">
							<p>
								<Icon name="heart" size={18} /><strong>
									{p.how.feel} of 5, {feelWords(p.how.feel)}
								</strong>
							</p>
							{#if p.how.note}<p class="note">{p.how.note}</p>{/if}
						</div>
					{/if}
					<div class="foot">
						<Button
							variant={p.stage === 'no-date' || p.stage === 'no-buddy' ? 'secondary' : 'quiet'}
							full
							href={href(p.rota)}
						>
							{p.stage === 'no-date'
								? 'Set their first Sunday'
								: p.stage === 'no-buddy'
									? 'Pick a buddy'
									: `Open ${p.rota}'s page`}
						</Button>
					</div>
				</Card>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
		gap: var(--gutter);
		align-items: stretch;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.grid > li {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.grid > li > :global(*) {
		flex: 1;
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	h2 {
		margin: 0;
		margin-right: auto;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	p,
	.facts {
		margin: 0;
	}
	.facts {
		display: grid;
		gap: var(--s-2);
		padding: 0;
		list-style: none;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.facts li,
	.how p:first-child {
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	.how {
		display: grid;
		gap: var(--s-1);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--accbg);
		font-size: var(--t-sm);
	}
	.note {
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
	.foot {
		margin-top: auto;
	}
</style>
