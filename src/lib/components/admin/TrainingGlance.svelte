<script lang="ts">
	// "Training at a glance" on a person's page: one row per job (name, steps done of total, the
	// Training tab's level in words). A row is a button that opens that job's path beside it.
	import { Badge, Card, JobCell } from '#lib/components/ui/index.js';

	type Tone = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';
	let {
		paths,
		selected,
		onpick,
		levelTone
	}: {
		paths: {
			job: string;
			tone: string;
			label: string;
			level: string;
			done: number;
			total: number;
		}[];
		selected: string;
		onpick: (job: string) => void;
		levelTone: (level: string) => 'ok' | 'info' | 'neutral';
	} = $props();
</script>

<Card tour="person-training" sem="training" title="Training at a glance" pad="flush">
	<ul class="ui-list glance">
		{#each paths as p (p.job)}
			<li class:on={p.job === selected}>
				<button
					type="button"
					class="grow"
					aria-pressed={p.job === selected}
					onclick={() => onpick(p.job)}
				>
					<JobCell job={p.tone as Tone} name={p.label} />
					<span class="gn">{p.done} of {p.total} steps</span>
					<span class="lv">
						<Badge tone={levelTone(p.level)}>{p.level || 'Not filled in'}</Badge>
					</span>
				</button>
			</li>
		{/each}
	</ul>
</Card>

<style>
	.glance {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.grow {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 8.5em;
		align-items: center;
		gap: 0 var(--s-3);
		width: 100%;
		padding: var(--s-2) var(--s-4);
		border: 0;
		background: transparent;
		font: inherit;
		color: inherit;
		text-align: left;
		cursor: pointer;
		min-height: var(--tap);
	}
	.gn {
		grid-column: 1;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.lv {
		grid-row: 1 / span 2;
		grid-column: 2;
		justify-self: start;
	}
	li.on .grow {
		background: var(--skybg);
	}
	.grow:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: -3px;
	}
</style>
