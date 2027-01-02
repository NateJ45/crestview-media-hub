<script lang="ts">
	// Sign-ups: everybody who signed up for a team this leader answers for, as one list, and beside it
	// (a tab) whoever is in their first eight weeks. The load leaves out what the reader may not see;
	// the list's own choices (`?team=`, an old `?view=band`, `?open=`) are read in the page, never in
	// the load (viewParam).
	import { page } from '$app/state';
	import JoinLink, { copyJoinLink } from '#lib/components/admin/JoinLink.svelte';
	import NewPeople from '#lib/components/admin/NewPeople.svelte';
	import SignupList from '#lib/components/admin/SignupList.svelte';
	import SignupSteps from '#lib/components/admin/SignupSteps.svelte';
	import { Button, Tabs } from '#lib/components/ui/index.js';
	import { plural } from '#lib/format.js';
	import { viewParam } from '#lib/view-param.js';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const weeks = $derived(data.weeks);
	const view = $derived(viewParam(page.url, 'view', weeks ? ['list', 'weeks'] : ['list'], 'list'));
	const LIST = '/admin/enquiries';
	const WEEKS = '/admin/enquiries?view=weeks';
	const waiting = $derived(data.signups.filter((s) => s.stage === 'new').length);

	let stepsOpen = $state(false);
</script>

{#if view === 'weeks' && weeks}
	<AdminHeader
		title="Sign-ups"
		status="{plural(weeks.people.length, 'person', 'people')} in their first eight weeks"
	>
		{#snippet actions()}
			<Button href="/admin/first-sunday" variant="secondary" icon="book">First Sunday pack</Button>
		{/snippet}
	</AdminHeader>
{:else}
	<AdminHeader
		title="Sign-ups"
		status={waiting
			? `${plural(waiting, 'person is', 'people are')} waiting for an answer`
			: 'Nobody is waiting for an answer'}
		phoneMenu={[
			{ label: 'What happens when someone signs up', onselect: () => (stepsOpen = true) },
			{ label: 'Copy join link', onselect: copyJoinLink }
		]}
	>
		{#snippet actions()}
			<Button variant="quiet" size="sm" icon="info" onclick={() => (stepsOpen = true)}>
				What happens when someone signs up
			</Button>
			<JoinLink />
		{/snippet}
	</AdminHeader>
{/if}

{#if weeks}
	<Tabs
		items={[
			{ href: LIST, label: 'Sign-ups' },
			{ href: WEEKS, label: 'First eight weeks' }
		]}
		current={view === 'weeks' ? WEEKS : LIST}
		label="Sign-up views"
		phone="chips"
	/>
{/if}

{#key view}
	{#if view === 'weeks' && weeks}
		<NewPeople people={weeks.people} />
	{:else}
		<SignupList
			signups={data.signups}
			teams={data.teams}
			others={data.others}
			firstSunday={data.firstSunday}
		/>
		<SignupSteps bind:open={stepsOpen} emailOn={data.emailOn} />
	{/if}
{/key}
