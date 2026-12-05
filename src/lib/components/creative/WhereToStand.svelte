<script lang="ts">
	// "Where to stand" on a shoot (docs/REFERENCE.md "Shot spots"): the spots a leader chose for this shoot,
	// by name and job, and a link that opens the room's map with them lit. Places only, never who.
	// A leader with no spots chosen yet gets "Choose spots" instead.
	import Icon from '../Icon.svelte';
	import { SPOT_JOB_WORDS, spotMapHref, spotsListHref, type SpotJob } from '#lib/shot-spots.js';

	let {
		where,
		shoot,
		canManage = false
	}: {
		where: {
			mapId: string;
			mapName: string;
			room: string;
			spots: { id: string; name: string; job: SpotJob }[];
		} | null;
		shoot: string;
		canManage?: boolean;
	} = $props();

	const chooseHref = $derived(
		where
			? `${spotMapHref(where.mapId)}?for=${encodeURIComponent(shoot)}`
			: `${spotsListHref}?for=${encodeURIComponent(shoot)}`
	);
</script>

{#if where && where.spots.length}
	<section class="wts" data-tour="shoot-spots">
		<h3>Where to stand</h3>
		<ul>
			{#each where.spots as s (s.id)}
				<li>
					<span class="dot" data-job={s.job} aria-hidden="true"><Icon name="pin" size={14} /></span>
					<span class="name">{s.name}</span>
					<span class="job">{SPOT_JOB_WORDS[s.job]}</span>
				</li>
			{/each}
		</ul>
		<div class="links">
			<a
				href={spotMapHref(
					where.mapId,
					where.spots.map((s) => s.id)
				)}
			>
				Open the map of {where.room}
				<Icon name="arrow-right" size={16} />
			</a>
			{#if canManage}<a class="quiet" href={chooseHref}>Change spots</a>{/if}
		</div>
	</section>
{:else if canManage}
	<a class="choose" href={chooseHref} data-tour="shoot-spots">
		<Icon name="pin" size={18} />
		<span>Choose where to stand for this shoot</span>
		<Icon name="arrow-right" size={16} />
	</a>
{/if}

<style>
	.wts {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		border: var(--ring-w-1) solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--row-table);
		padding: var(--s-1) var(--s-3);
	}
	li + li {
		border-top: var(--ring-w-1) solid var(--ln);
	}
	.dot {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: var(--s-6);
		height: var(--s-6);
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--acc);
	}
	.dot[data-job='photo'] {
		background: var(--photobg);
		color: var(--photo);
	}
	.dot[data-job='video'] {
		background: var(--videobg);
		color: var(--video);
	}
	.name {
		flex: 1 1 auto;
		min-width: 0;
		font-weight: var(--w-semi);
	}
	.job {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-4);
		align-items: center;
	}
	.links a,
	.choose {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		min-height: var(--btn-h);
		color: var(--acc);
		font-weight: var(--w-semi);
		text-decoration: none;
	}
	.links a:hover {
		text-decoration: underline;
	}
	.links a.quiet {
		color: var(--ink2);
		font-weight: var(--w-regular);
	}
	.choose {
		padding: var(--s-2) var(--s-3);
		border: var(--ring-w-1) dashed var(--ln2);
		border-radius: var(--r-lg);
		color: var(--ink);
		transition: background var(--dur-1) var(--ease-out);
	}
	.choose span {
		flex: 1 1 auto;
	}
	.choose:hover {
		background: var(--hi);
	}
	a:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-1);
	}
	@media (prefers-reduced-motion: reduce) {
		.choose {
			transition: none;
		}
	}
</style>
