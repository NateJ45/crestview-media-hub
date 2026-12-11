<script lang="ts">
	// "Go to": home as the front door to the whole hub (DESIGN.md "Home modules", "Go to").
	// One tile per place in the person's own menu, read from the same `focusNav` the sidebar
	// and the phone bar use, so capabilities, the shelf and team focus are decided once.
	// Quiet on purpose: it sits under the lead card and never competes with it.
	import { page } from '$app/state';
	import { HUB_SETTINGS, hubSettingsHref, leadGroups, leadTeamFor } from '#lib/lead-nav.js';
	import { can } from '#lib/capabilities.js';
	import { placesFrom } from '#lib/home/places.js';
	import { semKeyForPath } from '#lib/semantics.js';
	import { currentTeam, focusNav, workspaceTeams } from '#lib/team-focus.js';
	import IconTile from '../ui/IconTile.svelte';
	import { frameValue } from '#lib/frame-stream.svelte.js';

	const roles = $derived(page.data.myRoles);
	const data = $derived(
		page.data as {
			chatOn?: boolean;
			navTeam?: string | null;
			creativeSundays?: boolean;
		}
	);
	const team = $derived(currentTeam(page.url.pathname, workspaceTeams(roles), data.navTeam));
	const focus = $derived(
		focusNav({
			roles,
			focusOn: page.data.focus?.on === true,
			showEverything: page.data.focus?.showEverything,
			youthOn: page.data.youthOn === true,
			chatOn: data.chatOn === true,
			creativeSundays: data.creativeSundays ?? page.data.focus?.creativeSundays,
			team
		})
	);
	// A leader's tile is Lead (their team's Needs you); someone who only edits gets Hub settings.
	const leaders = $derived.by(() => {
		if (!can(roles, 'admin.enter')) return null;
		const lead = leadGroups(roles, leadTeamFor(roles, page.url.pathname, data.navTeam))[0];
		if (lead) return { href: lead.href, label: 'Lead' };
		const hub = hubSettingsHref(roles);
		return hub ? { href: hub, label: HUB_SETTINGS } : null;
	});
	const tiles = $derived(
		placesFrom(focus.sections, {
			leaders,
			chatUnread: Number(frameValue<number>(page.data, 'chatUnread') ?? 0)
		})
	);
</script>

{#if tiles.length}
	<section class="places" aria-labelledby="home-places-h" data-tour="home-places">
		<h2 id="home-places-h">Go to</h2>
		<ul>
			{#each tiles as p (p.href)}
				<li>
					<a class="place" href={p.href}>
						<IconTile sem={semKeyForPath(p.href) ?? 'fallback'} />
						<span class="words">
							<span class="name">
								<strong>{p.label}</strong>
								{#if p.count > 0}
									<span class="count">
										{p.count}<span class="visually-hidden"> {p.countWord}</span>
									</span>
								{/if}
							</span>
							{#if p.blurb}<span class="blurb">{p.blurb}</span>{/if}
						</span>
					</a>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.places {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	h2 {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		line-height: var(--lh-none);
	}
	ul {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		min-width: 0;
	}
	/* A phone tile stacks: the icon, the name, one or two lines on what is there. */
	.place {
		display: grid;
		align-content: start;
		gap: var(--s-2);
		min-width: 0;
		min-height: var(--row-list);
		padding: var(--s-3);
		border: var(--ring-w-1) solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
		color: var(--ink);
		text-decoration: none;
		transition:
			background var(--dur-1) var(--ease-out),
			border-color var(--dur-1) var(--ease-out),
			transform var(--dur-1) var(--ease-out);
	}
	.place:hover {
		background: var(--sf2);
		border-color: var(--ln2);
	}
	.place:active {
		transform: scale(0.985); /* raw-ok: the press scale shared by cards */
	}
	.words {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.name {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
	}
	.name strong {
		min-width: 0;
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}
	.count {
		flex: none;
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-body);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--ln);
	}
	.blurb {
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	/* Wider: the icon sits beside the words and the grid takes the width it is given. */
	@media (min-width: 640px) {
		ul {
			grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
			gap: var(--s-3);
		}
		.place {
			grid-template-columns: auto minmax(0, 1fr);
			align-items: center;
			align-content: center;
			gap: var(--s-3);
			padding: var(--s-3) var(--s-4);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.place {
			transition: none;
		}
		.place:active {
			transform: none;
		}
	}
</style>
