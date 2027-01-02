<script lang="ts">
	import { jobName } from '#lib/catalog.js';
	// Who could cover: for each job someone can't make, the people free and trained that day, as chips
	// (fields suggest_<slot>; the server keeps a name only if it is on this list). An AV pick is
	// asked by the hub, once (suggested-asks.ts), and the words above the send button say so; a
	// Creative pick is somebody who already said yes, told to the leaders only. Used by every "I can't
	// make it" form, so all show the same list.
	import { Badge } from '#lib/components/ui/index.js';
	import { TOLD, askWords } from '#lib/cant-words.js';
	import { slotTeam } from '#lib/slots.js';
	import { isDesk } from '#lib/team-pick.js';
	import type { SlotKey } from '#lib/rota-types.js';
	import type { CoverName } from '#lib/server/requests.js';
	import type { JobTone } from '#lib/team.js';
	import ChoiceChip from './ChoiceChip.svelte';

	type Job = { slot: SlotKey; role: string; tone: JobTone };

	let {
		id,
		jobs: all,
		cover = {},
		agreed = $bindable({})
	}: {
		/** Keeps heading ids unique when more than one form is on the page. */
		id: string;
		jobs: Job[];
		cover?: Partial<Record<SlotKey, CoverName[]>>;
		/** Per job: the name picked, or '' for nobody. */
		agreed?: Record<string, string>;
	} = $props();

	// Cover is only looked up for AV and Creative, so nothing is said about another team's place.
	const jobs = $derived(all.filter((j) => isDesk(slotTeam(j.slot))));
	const coverJobs = $derived(jobs.filter((j) => (cover[j.slot] ?? []).length > 0));
	const isAv = (j: Job) => slotTeam(j.slot) === 'av';
	const picked = $derived([
		...new Set(coverJobs.filter((j) => isAv(j) && agreed[j.slot]).map((j) => agreed[j.slot]))
	]);
	const noCover = $derived(jobs.filter((j) => !(cover[j.slot] ?? []).length));
</script>

{#if jobs.length}
	<section class="cover" aria-labelledby="cover-h-{id}">
		<input type="hidden" name="told" value={TOLD} />
		<h3 class="cover-h" id="cover-h-{id}">
			{jobs.some(isAv) ? 'Who could do it instead?' : 'Has someone already said yes?'}
		</h3>
		{#each coverJobs as j (j.slot)}
			{@const names = cover[j.slot] ?? []}
			<fieldset class="pick">
				<legend class:visually-hidden={jobs.length === 1}>
					{#if jobs.length > 1}<Badge tone={j.tone}>{jobName(j.role)}</Badge>{/if}
					Who could cover {jobName(j.role)}
				</legend>
				<p class="hint-p">
					These people are free that day. You don't have to {isAv(j)
						? 'pick anyone'
						: 'ask anyone'}: the leaders will{isAv(j) ? ' find someone' : ''}.
				</p>
				<!-- Two columns of equal tiles. "No one yet" takes the whole first row when the names
				     come to an even number, so the grid never ends on a lone tile. -->
				<div class="chips">
					<div class:wide={names.length % 2 === 0}>
						<ChoiceChip
							shape="tile"
							type="radio"
							name="suggest_{j.slot}"
							value=""
							label={isAv(j) ? 'No one in mind' : 'No one yet'}
							hint={isAv(j) ? 'The leaders will find someone' : 'The leaders will ask'}
							checked={!agreed[j.slot]}
							onchange={() => (agreed[j.slot] = '')}
						/>
					</div>
					{#each names as c (c.name)}
						<div>
							<ChoiceChip
								shape="tile"
								type="radio"
								name="suggest_{j.slot}"
								value={c.name}
								label={isAv(j) ? c.name : `${c.name} said yes`}
								hint={c.beside ? 'Still learning: with someone beside' : 'Trained for this job'}
								checked={agreed[j.slot] === c.name}
								onchange={() => (agreed[j.slot] = c.name)}
							/>
						</div>
					{/each}
				</div>
			</fieldset>
		{/each}
		{#each noCover as j (j.slot)}
			<p class="hint-p">
				{#if jobs.length > 1}<Badge tone={j.tone}>{jobName(j.role)}</Badge>{/if}
				Nobody else is free and trained for {jobName(j.role)} that day. The leaders will find someone.
			</p>
		{/each}
		<p class="hint-p" aria-live="polite">
			{#if picked.length}The leaders are told. {askWords(picked)}{/if}
		</p>
	</section>
{/if}

<style>
	.cover {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.cover-h {
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	.pick {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	.pick legend {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		padding: 0;
		font-weight: var(--w-semi);
	}
	.hint-p {
		color: var(--ink2);
		line-height: var(--lh-body);
	}
	.chips {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-2);
	}
	.chips > div {
		display: flex;
		min-width: 0;
	}
	@media (min-width: 480px) {
		.chips {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.chips > .wide {
			grid-column: 1 / -1;
		}
	}
</style>
