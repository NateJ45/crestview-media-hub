<script lang="ts">
	// Sign-ups: up to three parts on one page, each only for who may open it (the load leaves the
	// others out of the data). "AV and Creative" is the Try a Sunday board; "Band and choir" is the
	// worship board with "Bring them in"; "First eight weeks" is new people. With one part there are
	// no tabs. The view is read here from `?view=` (viewParam), never in the load.
	import { page } from '$app/state';
	import JoinLink, { copyJoinLink } from '#lib/components/admin/JoinLink.svelte';
	import EnquiryBoard from '#lib/components/admin/EnquiryBoard.svelte';
	import NewPeople from '#lib/components/admin/NewPeople.svelte';
	import { Button, Tabs } from '#lib/components/ui/index.js';
	import { viewParam } from '#lib/view-param.js';
	import type { SignupBoard } from '#lib/server/enquiries-route.js';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type View = 'av' | 'band' | 'weeks';
	const views = $derived((['av', 'band', 'weeks'] as const).filter((v) => data.parts[v]));
	const view = $derived(viewParam(page.url, 'view', views, views[0] ?? 'av') as View);
	const tabs = $derived(
		views.map((v) => ({
			href: v === 'av' ? '/admin/enquiries' : `/admin/enquiries?view=${v}`,
			label: { av: 'AV and Creative', band: 'Band and choir', weeks: 'First eight weeks' }[v]
		}))
	);
	const currentHref = $derived(
		view === 'av' ? '/admin/enquiries' : `/admin/enquiries?view=${view}`
	);
	// The AV and Creative board keeps its top-level fields; the worship board is `data.band`.
	const avBoard = $derived(data.enquiries ? (data as unknown as SignupBoard) : null);
	const title = $derived(
		views.length > 1 ? 'Sign-ups' : { av: 'Enquiries', band: 'Sign-ups', weeks: 'New people' }[view]
	);

	let stepsOpen = $state(false);
</script>

{#if view === 'weeks' && data.weeks}
	<AdminHeader
		{title}
		status="{data.weeks.people.length} {data.weeks.people.length === 1
			? 'person'
			: 'people'} in their first eight weeks"
	>
		{#snippet actions()}
			<Button href="/admin/first-sunday" variant="secondary" icon="book">First Sunday pack</Button>
		{/snippet}
	</AdminHeader>
{:else}
	<AdminHeader
		{title}
		phoneMenu={[
			{ label: 'What happens when someone signs up', onselect: () => (stepsOpen = true) },
			{ label: 'Copy join link', onselect: copyJoinLink }
		]}
	>
		{#snippet actions()}
			<Button variant="quiet" size="sm" icon="info" onclick={() => (stepsOpen = true)}>
				What happens when someone signs up
			</Button>
			<JoinLink variant="primary" />
		{/snippet}
	</AdminHeader>
{/if}

{#if tabs.length > 1}
	<Tabs items={tabs} current={currentHref} label="Sign-up views" phone="chips" />
{/if}

{#key view}
	{#if view === 'weeks' && data.weeks}
		<NewPeople people={data.weeks.people} />
	{:else if view === 'band' && data.band}
		<EnquiryBoard board={data.band} moveAction="?/bandMove" bind:stepsOpen />
	{:else if avBoard}
		<EnquiryBoard board={avBoard} bind:stepsOpen />
	{/if}
{/key}
