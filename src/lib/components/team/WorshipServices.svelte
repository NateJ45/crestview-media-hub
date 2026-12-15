<script lang="ts">
	// This Sunday's services on the worship home (2026-12-05 polish): one card per service, its
	// crew as a grid of small tiles (face, first name, job under it) that fills the card's width,
	// two to four across, instead of rows with an empty middle. A job still needed is a calm
	// dashed "Someone needed" tile, never red. First names only, already cut down
	// by worship-view.ts; nothing here reads the rota.
	import { serviceName } from '#lib/catalog.js';
	import { Avatar, Card, JobCell } from '../ui/index.js';
	import type { WorshipService } from '#lib/server/worship-view.js';

	let { services, time }: { services: WorshipService[]; time: (v: string | null) => string } =
		$props();
</script>

<!-- Keyed by place too: two special services on a date each have a "Contemporary" card. -->
{#each services as g, i (g.title + i)}
	<Card title={serviceName(g.title)} figure="{time(g.time)}, {g.room}">
		<ul class="crew">
			{#each g.members as m (m.slot)}
				<li class="mate" class:needed={m.needed}>
					<Avatar name={m.first} size={40} open={m.needed} />
					<span class="who">
						<span class="name">{m.needed ? 'Someone needed' : m.first}</span>
						<JobCell job={m.tone} name={m.job} />
					</span>
				</li>
			{/each}
		</ul>
	</Card>
{/each}

<style>
	.crew {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
		gap: var(--s-2);
	}
	.mate {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-3);
		border: 1px solid var(--ln); /* raw-ok: hairline */
		border-radius: var(--r-sm);
		background: var(--sf);
	}
	.mate.needed {
		border-style: dashed;
		background: var(--sf2);
	}
	.who {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
	}
	.name {
		font-weight: var(--w-semi);
		overflow-wrap: break-word;
	}
	/* The job cell is a fixed-width column elsewhere; here it is only as wide as its words and
	   never breaks one in two. */
	.who :global(.jc) {
		inline-size: auto;
		max-inline-size: 100%;
	}
	.who :global(.nm) {
		overflow-wrap: break-word;
	}
</style>
