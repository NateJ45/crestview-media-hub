<script lang="ts">
	// Roles and teams: up to three parts on one page, each for who holds its capability (the load leaves a
	// part out of the data otherwise). Roles is the people list, Your team a team lead's own team, Teams the
	// team list. With one part there is no row of tabs. The view is the URL's ?view=, read here and not by
	// the load, so a tab click re-slices what the page already holds (src/lib/view-param.ts).
	import { page } from '$app/state';
	import { Tabs } from '#lib/components/ui/index.js';
	import ManageTeamsDesk from '#lib/components/people/ManageTeamsDesk.svelte';
	import RolesDesk from '#lib/components/people/RolesDesk.svelte';
	import YourTeamDesk from '#lib/components/people/YourTeamDesk.svelte';
	import type { DeskHeader } from '#lib/components/people/desk-head.js';
	import { viewParam } from '#lib/view-param.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const PARTS = [
		{ view: 'roles', label: 'Roles', has: () => !!data.rolesDesk },
		{ view: 'team', label: 'Your team', has: () => !!data.yourTeam },
		{ view: 'teams', label: 'Teams', has: () => !!data.manageTeams }
	] as const;
	const open = $derived(PARTS.filter((p) => p.has()));
	const views = $derived(open.map((p) => p.view));
	// A part this person may not have is the first one they do (never an empty page).
	const view = $derived(viewParam(page.url, 'view', views, views[0] ?? 'roles'));
	const tabs = $derived(
		open.map((p, i) => ({
			href: i === 0 ? '/admin/people/roles' : `/admin/people/roles?view=${p.view}`,
			label: p.label
		}))
	);
	const current = $derived(tabs[Math.max(0, views.indexOf(view))]?.href);
</script>

{#snippet head(h: DeskHeader)}
	<AdminHeader title="Roles and teams" {...h} />
	{#if tabs.length > 1}
		<Tabs items={tabs} {current} label="Roles and teams" phone="chips" />
	{/if}
{/snippet}

{#if view === 'roles' && data.rolesDesk}
	<RolesDesk desk={data.rolesDesk} {form} {head} />
{:else if view === 'team' && data.yourTeam}
	<YourTeamDesk desk={data.yourTeam} {form} {head} />
{:else if view === 'teams' && data.manageTeams}
	<ManageTeamsDesk desk={data.manageTeams} {head} />
{/if}
