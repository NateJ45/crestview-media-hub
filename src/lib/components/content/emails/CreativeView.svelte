<script lang="ts">
	// Creative email previews: the shoot-week email as one person would get it, then each leader
	// alert that is true now. Nothing is sent. Picking a person is a plain GET form on its own
	// query name (`creativePerson`), so it never mixes with the emails view's `person`.
	import ContentList from '#lib/components/content/ContentList.svelte';
	import EmailPreview from '#lib/components/content/EmailPreview.svelte';
	import { Button, Card, Field } from '#lib/components/ui/index.js';
	import type { EmailsView } from '#lib/emails-views.js';
	import { longDate } from '#lib/team.js';
	import ShowMenu from './ShowMenu.svelte';
	import type { CreativeData } from './types.js';

	let { data }: { data: CreativeData } = $props();
	const c = $derived(data.creative);
	let person = $state('');
	$effect.pre(() => {
		person = data.creative.person;
	});
	const views = $derived(data.views as readonly EmailsView[]);
	const status = $derived(
		`Previews only, nothing is sent. ${c.on ? 'Creative emails are on.' : 'Creative emails are off.'}`
	);
</script>

<ContentList title="Creative emails" {status}>
	{#snippet start()}
		<ShowMenu view="creative" {views} />
	{/snippet}
	{#snippet grid()}
		<Card title="Shoot week" label="Shoot-week email preview">
			{#if !c.shoots}
				<p>No shoot in the week from {longDate(c.from)}, so no email would go.</p>
			{:else if !c.person}
				<p>Nobody on the Creative team could get it yet.</p>
			{:else}
				<form method="GET" action="/admin/emails" class="cm-pick">
					<input type="hidden" name="view" value="creative" />
					<Field
						type="select"
						label="Preview for"
						id="cm-person"
						name="creativePerson"
						bind:value={person}
						options={c.people.map((p) => ({ value: p, label: p }))}
					/>
					<Button type="submit" variant="secondary">Show</Button>
				</form>
				{#if c.preview}
					<EmailPreview
						subject={c.preview.subject}
						preheader=""
						html={c.preview.html}
						text={c.preview.text}
						frameTitle="The shoot-week email as {c.person} would see it"
					/>
				{/if}
			{/if}
		</Card>

		<Card title="Leader alerts" label="Leader alert previews">
			{#each c.alerts as a (a.key)}
				<EmailPreview
					subject={a.subject}
					preheader=""
					html={a.html}
					text={a.text}
					frameTitle={a.subject}
				/>
			{:else}
				<p>Nothing needs an alert just now.</p>
			{/each}
		</Card>
	{/snippet}
</ContentList>

<style>
	.cm-pick {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
		align-items: flex-end;
	}
</style>
