<script lang="ts">
	// The people behind "Who to grab", today (docs/DESIGN.md "Who it is today"): whoever is on the
	// card's job at this service, then the team's leaders, each with the one way this viewer can
	// reach them from here. A number shows only where the team directory already shows it to them,
	// "Write" only where Chat would open; somebody with neither is still named, with no button.
	// It is asked for once the card is open (never in the page's own data: /my/help is kept on the
	// phone and a kept page holds no contact details), and when it cannot be read nothing is drawn,
	// because the card's own words already say who to grab.
	import { onMount } from 'svelte';
	import { startDm } from '#lib/chat-dm.js';
	import { Avatar, Button, Skeleton } from '#lib/components/ui/index.js';
	import type { GearJob } from '#lib/gear.js';
	import {
		firstReachable,
		helpList,
		readHelpWho,
		type HelpPerson,
		type HelpWho
	} from '#lib/help-people.js';
	import { rise } from '#lib/motion.js';
	import { telHref } from '#lib/profiles.js';

	let {
		job,
		lead = false,
		stay = false,
		title = ''
	}: {
		job: GearJob | '';
		/** A heading over the people, for a place with no "Who to grab" of its own (the list of
		 *  problems). Drawn only while there is somebody to name. */
		title?: string;
		/** Reaching somebody is the main thing to do here: the first button is the solid one. */
		lead?: boolean;
		/** Keep the screen that is open (the live sheet): no "Write", which would leave it. */
		stay?: boolean;
	} = $props();

	let who = $state<HelpWho | null>(null);
	let asking = $state(true);
	let opening = $state('');
	let problem = $state('');
	onMount(() => {
		readHelpWho()
			.then((w) => (who = w))
			.catch(() => {})
			.finally(() => (asking = false));
	});

	const people = $derived(
		helpList(who, job).map((p) => (stay && !p.phone ? { ...p, pid: '' } : p))
	);
	const first = $derived(firstReachable(people));
	const ask = $derived(!stay && !!who?.ask && !first);

	async function write(p: HelpPerson) {
		if (opening) return;
		opening = p.pid;
		problem = '';
		problem = (await startDm([p.pid])) ?? '';
		opening = '';
	}
</script>

{#if asking}
	{#if title}<h2 class="title">{title}</h2>{/if}
	<div class:card={!!title}>
		<Skeleton variant="rows" lines={2} delay={0} label="Finding who is here today" />
	</div>
{:else if people.length || ask}
	{#if title}<h2 class="title">{title}</h2>{/if}
	<div class="who" class:card={!!title} in:rise={{ y: 4 }}>
		{#if people.length}
			<ul aria-label="Who that is today">
				{#each people as p (`${p.name} ${p.here}`)}
					<li>
						<Avatar name={p.name} size={40} face={p.face} />
						<p>
							<strong>{p.name}</strong>
							<span>{p.here}</span>
							{#if p.phone}<span class="no">{p.phone}</span>{/if}
						</p>
						{#if p.phone}
							<Button
								href={telHref(p.phone)}
								icon="phone"
								variant={lead && p === first ? 'primary' : 'secondary'}
								aria-label="Call {p.name}"
							>
								Call
							</Button>
						{:else if p.pid}
							<Button
								type="button"
								icon="chat"
								variant={lead && p === first ? 'primary' : 'secondary'}
								busy={opening === p.pid}
								disabled={!!opening && opening !== p.pid}
								aria-label="Write to {p.name}"
								onclick={() => write(p)}
							>
								Write
							</Button>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
		{#if problem}
			<p class="err" role="alert">{problem}</p>
		{/if}
		{#if ask || (problem && who?.ask)}
			<Button href="/my/chat/ask" icon="chat" variant={lead && ask ? 'primary' : 'secondary'}>
				Ask the leaders
			</Button>
		{/if}
	</div>
{/if}

<style>
	.title {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	/* On a page of its own it is a card, like the rows it stands under. */
	.card {
		padding: var(--s-1) var(--s-3) var(--s-1) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	.who {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-3);
		width: 100%;
		min-width: 0;
	}
	ul {
		display: flex;
		flex-direction: column;
		width: 100%;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: calc(var(--tap) + var(--s-3));
		padding-block: var(--s-2);
	}
	li + li {
		border-top: 1px solid var(--ln);
	}
	li p {
		flex: 1;
		display: flex;
		flex-direction: column;
		margin: 0;
		min-width: 0;
		line-height: var(--lh-snug);
	}
	li strong {
		font-size: var(--t-md);
	}
	li span {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	/* The booth's computer has no phone in it: the number is there to read and dial. */
	.no {
		display: none;
		font-variant-numeric: tabular-nums;
	}
	@media (min-width: 640px) {
		.no {
			display: inline;
		}
	}
	.err {
		margin: 0;
		font-weight: var(--w-semi);
		color: var(--bad);
	}
</style>
