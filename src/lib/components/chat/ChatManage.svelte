<script lang="ts">
	// Rooms and shelf (docs/REFERENCE.md "Team chat", DESIGN.md "Chat"): leaders anywhere and team leads in
	// their own team make and archive custom rooms; leaders keep the team emoji and the GIF shelf.
	// Every action is checked again on the server. Archiving always asks in words first, and what
	// the form says back sits beside the form it belongs to, calmly. Chat settings (build A1) shows
	// one part at a time (`only`): Rooms (with Move up and Move down), Emoji or GIF shelf.
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { Button, Field, IconButton } from '#lib/components/ui/index.js';
	import type { ShelfGif } from '#lib/chat.js';
	import ChatGif from './ChatGif.svelte';
	import { TEAM_LABELS, type TeamId } from '#lib/teams.js';

	let {
		data,
		form,
		only
	}: {
		only: 'rooms' | 'emoji' | 'gifs';
		data: {
			mayCreate: (TeamId | 'everyone')[];
			custom: { id: string; label: string; team: TeamId | null }[];
			manageShelf: {
				emoji: { id: string; code: string; label: string; url: string }[];
				gifs: ShelfGif[];
			} | null;
		};
		form?: { form?: string; problem?: string; done?: string } | null;
	} = $props();

	const teamOptions = $derived(
		data.mayCreate.map((t) => ({ value: t, label: t === 'everyone' ? 'Everyone' : TEAM_LABELS[t] }))
	);
	let team = $state('');
	let title = $state('');
	let code = $state('');
	let emojiLabel = $state('');
	let gifTitle = $state('');
	let busy = $state<string | null>(null);
	/** The archive that is waiting for a yes: `room:<id>` or `shelf:<id>`. */
	let asking = $state<string | null>(null);

	$effect(() => {
		if (!team && teamOptions.length) team = teamOptions[0].value;
	});

	const submit =
		(name: string): SubmitFunction =>
		() => {
			busy = name;
			return async ({ update }) => {
				await update();
				busy = null;
				asking = null;
			};
		};

	const says = (name: string) => (form && form.form === name ? form : null);
	const roomSays = $derived(says('room'));
	const roomsSays = $derived(says('rooms'));
	const emojiSays = $derived(says('emoji'));
	const gifSays = $derived(says('gif'));
	const shelfSays = $derived(says('shelf'));
	const orderSays = $derived(says('order'));
</script>

<div class="manage">
	{#snippet notice(r: { problem?: string; done?: string } | null)}
		{#if r?.problem}
			<p class="say problem" role="alert">{r.problem}</p>
		{:else if r?.done}
			<p class="say" role="status">{r.done}</p>
		{/if}
	{/snippet}

	{#if only === 'rooms' && !data.mayCreate.length}
		<p class="quiet">Leaders and team leads make rooms here.</p>
	{/if}
	{#if only === 'rooms' && data.mayCreate.length}
		<section class="block" aria-labelledby="make-h">
			<h2 id="make-h">Make a room</h2>
			<form method="POST" action="?/room" use:enhance={submit('room')} class="form">
				<Field
					id="room-team"
					label="Team"
					type="select"
					name="team"
					bind:value={team}
					options={teamOptions}
					hint="Only the team can read it. Leaders can read every room."
				/>
				<Field
					id="room-title"
					label="Name"
					name="title"
					bind:value={title}
					max={40}
					autocomplete="off"
				/>
				<div class="row">
					<Button type="submit" busy={busy === 'room'} busyLabel="Making">Make the room</Button>
					{@render notice(roomSays)}
				</div>
			</form>
		</section>

		<section class="block" aria-labelledby="rooms-h">
			<h2 id="rooms-h">Rooms</h2>
			{#if data.custom.length}
				<ul class="list">
					{#each data.custom as r, i (r.id)}
						<li class="item">
							<form method="POST" action="?/archiveRoom" use:enhance={submit(`room:${r.id}`)}>
								<input type="hidden" name="room" value={r.id} />
								<span class="label">
									{r.label}
									<span class="meta">{r.team ? TEAM_LABELS[r.team] : 'Everyone'}</span>
								</span>
								<span class="order">
									<IconButton
										icon="arrow-up"
										label="Move {r.label} up"
										type="submit"
										formaction="?/moveRoom&dir=up"
										disabled={i === 0}
									/>
									<IconButton
										icon="arrow-down"
										label="Move {r.label} down"
										type="submit"
										formaction="?/moveRoom&dir=down"
										disabled={i === data.custom.length - 1}
									/>
								</span>
								{#if asking === `room:${r.id}`}
									<span class="sure" role="group" aria-label="Archive {r.label}">
										<span class="ask">Archive {r.label}? Its messages stay for leaders.</span>
										<Button type="submit" variant="danger" size="sm" busy={busy === `room:${r.id}`}>
											Yes, archive
										</Button>
										<Button type="button" variant="quiet" size="sm" onclick={() => (asking = null)}>
											Keep it
										</Button>
									</span>
								{:else}
									<Button
										type="button"
										variant="quiet"
										size="sm"
										onclick={() => (asking = `room:${r.id}`)}
									>
										Archive
									</Button>
								{/if}
							</form>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="quiet">No rooms of your own yet.</p>
			{/if}
			{@render notice(roomsSays)}
			{@render notice(orderSays)}
		</section>
	{/if}

	{#if data.manageShelf && only === 'emoji'}
		<section class="block" aria-labelledby="emoji-h">
			<h2 id="emoji-h">Team emoji</h2>
			<form
				method="POST"
				action="?/emoji"
				enctype="multipart/form-data"
				use:enhance={submit('emoji')}
				class="form"
			>
				<Field
					id="emoji-code"
					label="Name"
					name="code"
					bind:value={code}
					max={24}
					hint="People type it between colons, like :amen:. Lower case letters, numbers and underscores."
					autocomplete="off"
				/>
				<Field
					id="emoji-label"
					label="Label"
					name="label"
					bind:value={emojiLabel}
					max={40}
					hint="What it is called when someone points at it."
					autocomplete="off"
				/>
				<Field
					id="emoji-file"
					label="Picture"
					hint="PNG, JPEG or WebP, under 256 KB. Location is taken out."
				>
					{#snippet children(a)}
						<input
							class="input"
							type="file"
							name="file"
							accept="image/png,image/jpeg,image/webp"
							{...a}
						/>
					{/snippet}
				</Field>
				<div class="row">
					<Button type="submit" busy={busy === 'emoji'} busyLabel="Adding">Add the emoji</Button>
					{@render notice(emojiSays)}
				</div>
			</form>
			{#if data.manageShelf.emoji.length}
				<ul class="grid" aria-label="Team emoji">
					{#each data.manageShelf.emoji as e (e.id)}
						<li class="tile">
							<form method="POST" action="?/archiveShelf" use:enhance={submit(`shelf:${e.id}`)}>
								<input type="hidden" name="id" value={e.id} />
								<img class="pic" src={e.url} alt="" draggable="false" />
								<span class="code">:{e.code}:</span>
								<span class="meta">{e.label}</span>
								{#if asking === `shelf:${e.id}`}
									<span class="sure">
										<span class="ask">Take :{e.code}: off the shelf?</span>
										<Button type="submit" variant="danger" size="sm">Yes, archive</Button>
										<Button type="button" variant="quiet" size="sm" onclick={() => (asking = null)}>
											Keep it
										</Button>
									</span>
								{:else}
									<Button
										type="button"
										variant="quiet"
										size="sm"
										onclick={() => (asking = `shelf:${e.id}`)}
									>
										Archive
									</Button>
								{/if}
							</form>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="quiet">No team emoji yet.</p>
			{/if}
		</section>
	{/if}
	{#if data.manageShelf && only === 'gifs'}
		<section class="block" aria-labelledby="gif-h">
			<h2 id="gif-h">GIF shelf</h2>
			<form
				method="POST"
				action="?/gif"
				enctype="multipart/form-data"
				use:enhance={submit('gif')}
				class="form"
			>
				<Field
					id="gif-title"
					label="Title"
					name="title"
					bind:value={gifTitle}
					max={40}
					hint="People search by this, and it is read out as the picture's description."
					autocomplete="off"
				/>
				<Field id="gif-file" label="GIF" hint="GIF only, under 4 MB.">
					{#snippet children(a)}
						<input class="input" type="file" name="file" accept="image/gif" {...a} />
					{/snippet}
				</Field>
				<div class="row">
					<Button type="submit" busy={busy === 'gif'} busyLabel="Adding">Add to the shelf</Button>
					{@render notice(gifSays)}
				</div>
			</form>
			{#if data.manageShelf.gifs.length}
				<ul class="grid" aria-label="GIF shelf">
					{#each data.manageShelf.gifs as g (g.id)}
						<li class="tile">
							<form method="POST" action="?/archiveShelf" use:enhance={submit(`shelf:${g.id}`)}>
								<input type="hidden" name="id" value={g.id} />
								<ChatGif id={g.id} still controls={false} fill />
								<span class="meta">{g.title}</span>
								{#if asking === `shelf:${g.id}`}
									<span class="sure">
										<span class="ask">Take {g.title} off the shelf?</span>
										<Button type="submit" variant="danger" size="sm">Yes, archive</Button>
										<Button type="button" variant="quiet" size="sm" onclick={() => (asking = null)}>
											Keep it
										</Button>
									</span>
								{:else}
									<Button
										type="button"
										variant="quiet"
										size="sm"
										onclick={() => (asking = `shelf:${g.id}`)}
									>
										Archive
									</Button>
								{/if}
							</form>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="quiet">No GIFs on the shelf yet.</p>
			{/if}
			{@render notice(shelfSays)}
		</section>
	{/if}
</div>

<style>
	.manage {
		display: flex;
		flex-direction: column;
		gap: var(--s-6);
	}
	.order {
		display: flex;
		gap: var(--s-h);
	}
	.block {
		display: grid;
		gap: var(--s-3);
		/* One measure for every field, so a select, a name box and its counter share one edge. */
		max-width: var(--measure-form-min);
	}
	h2 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.form {
		display: grid;
		gap: var(--s-3);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.say {
		margin: 0;
		color: var(--ink);
		font-size: var(--t-sm);
	}
	.problem {
		font-weight: var(--w-semi);
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.list {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	/* Name, the two arrows, Archive: the same three columns on every row at every width. */
	.item form {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto auto;
		align-items: center;
		gap: var(--s-2);
		padding: var(--s-2) 0;
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline between rooms */
	}
	.label {
		display: flex;
		flex-direction: column;
		font-size: var(--t-base);
		font-weight: var(--w-medium);
	}
	.meta {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-regular);
	}
	.sure {
		grid-column: 1 / -1;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
	.ask {
		color: var(--ink);
		font-size: var(--t-sm);
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 9rem), 1fr));
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.tile form {
		display: grid;
		gap: var(--s-1);
		align-content: start;
		height: 100%;
		padding: var(--s-2);
		border-radius: var(--r-lg);
		background: var(--sf2);
	}
	.pic {
		width: var(--s-12);
		height: var(--s-12);
		object-fit: contain;
	}
	.code {
		overflow-wrap: anywhere;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
</style>
