<script lang="ts">
	// "Ask for a shoot" on a post card (docs/REFERENCE.md "Social desk"): drafts a shoot on the shoot board
	// with the post's shot list as the brief, then links it. A coordinator or the Creative leader
	// (social.manage) fills in the day, the times and the place; the title, kind, number of
	// people and brief start filled in and can be changed. After it exists the card says which
	// shoot and when, and links to the shoot board. Nothing here emails anyone.
	import { enhance } from '$app/forms';
	import { Button, Card, Field, Sheet } from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import { KIND_WORDS, MAX_NEEDS, SHOOT_KINDS } from '#lib/shoots.js';
	import { fmtDay } from '#lib/components/health/dates.js';

	let {
		shoot,
		draft,
		canManage,
		message = null
	}: {
		shoot: { id: string; title: string; date: string } | null;
		draft: { title: string; kind: string; needs: string; date: string; brief: string };
		canManage: boolean;
		message?: string | null;
	} = $props();

	let open = $state(false);
	let busy = $state(false);
	let title = $state('');
	let kind = $state('');
	let needs = $state('');
	let date = $state('');
	let start = $state('');
	let endTime = $state('');
	let place = $state('');
	let brief = $state('');

	const ask = () => {
		title = draft.title;
		kind = draft.kind;
		needs = draft.needs;
		date = draft.date;
		brief = draft.brief;
		open = true;
	};
</script>

{#if shoot || canManage}
	<Card title="Shoot" titleId="sp-shoot" sem="shoots" level={2}>
		{#if shoot}
			<p class="line">
				Shoot: <a href="/my/shoots">{shoot.title}</a>, {fmtDay(shoot.date)}
			</p>
		{:else}
			<p class="line">
				Need pictures or footage for this post? Ask for a shoot and the shot list goes with it.
			</p>
			<Button variant="secondary" icon="camera" full onclick={ask}>Ask for a shoot</Button>
		{/if}
	</Card>
{/if}

<Sheet bind:open title="Ask for a shoot">
	<form
		method="POST"
		action="?/shoot"
		class="stack"
		use:enhance={() => {
			busy = true;
			return async ({ result, update }) => {
				await update({ reset: false });
				busy = false;
				if (result.type === 'success') open = false;
			};
		}}
	>
		{#if message}<Notice bad>{message}</Notice>{/if}
		<Field label="Title" id="shoot-title" name="title" bind:value={title} max={120} />
		<div class="row">
			<Field
				label="Kind"
				id="shoot-kind"
				name="kind"
				type="select"
				bind:value={kind}
				options={SHOOT_KINDS.map((k) => ({ value: k, label: KIND_WORDS[k] }))}
			/>
			<Field
				label="How many people"
				id="shoot-needs"
				name="needs"
				type="number"
				bind:value={needs}
				min={1}
				max={MAX_NEEDS}
			/>
		</div>
		<div class="row">
			<Field label="Day" id="shoot-date" name="date" type="date" bind:value={date} />
			<Field label="Starts" id="shoot-start" name="start" type="time" bind:value={start} />
			<Field label="Ends" id="shoot-end" name="endTime" type="time" bind:value={endTime} optional />
		</div>
		<Field label="Place" id="shoot-place" name="place" bind:value={place} max={120} optional />
		<Field
			label="Brief"
			id="shoot-brief"
			name="brief"
			type="textarea"
			rows={8}
			bind:value={brief}
			optional
			hint="The shot list to start with. Change anything."
		/>
		<Button type="submit" {busy} icon="camera" full>Put it on the shoot board</Button>
	</form>
</Sheet>

<style>
	.line {
		margin: 0 0 var(--s-3);
	}
	.line:last-child {
		margin-bottom: 0;
	}
	.row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
		gap: var(--s-3);
	}
</style>
