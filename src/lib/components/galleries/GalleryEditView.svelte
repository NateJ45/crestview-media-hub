<script lang="ts">
	// Edit a gallery: details and audience, the pictures, links for someone outside the hub, and
	// putting it away. Four cards, each with its own save, so nothing is lost by saving another.
	// Pictures are picked from library items cleared for use only; a picture picked here that is
	// later held simply stops showing. A new link's address appears once, with a copy button.
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import {
		Button,
		Card,
		EmptyState,
		Field,
		Hidden,
		PageHeader,
		Sheet
	} from '#lib/components/ui/index.js';
	import { GALLERY_TEAMS } from '#lib/galleries.js';
	import { TEAM_LABELS } from '#lib/teams.js';
	import { toast } from '#lib/toast.svelte.js';
	import { fmtAgo } from '../../../routes/(admin)/admin/format.js';

	type Props = {
		data: import('../../../routes/(team)/my/galleries/[id]/edit/$types.js').PageData;
		form?: import('../../../routes/(team)/my/galleries/[id]/edit/$types.js').ActionData;
	};
	let { data, form }: Props = $props();
	type Shape = { message?: string; link?: string; expiresAt?: string; field?: string } | null;
	const f = $derived(form as Shape);

	let title = $state(untrack(() => data.gallery.title));
	let note = $state(untrack(() => data.gallery.note));
	let staff = $state(untrack(() => data.gallery.shareStaff));
	let teams = $state<Record<string, boolean>>(
		untrack(() => Object.fromEntries(GALLERY_TEAMS.map((t) => [t, data.gallery.teams.includes(t)])))
	);
	let picked = $state<string[]>(untrack(() => [...data.picked]));
	let days = $state(String(untrack(() => data.defaultDays)));
	let label = $state('');
	let busy = $state(false);
	// The share sheet opens straight away from the gallery page's "Share with a link".
	let sharing = $state(untrack(() => page.url.searchParams.has('share')));
	const liveLinks = $derived(data.links.filter((l) => l.live).length);

	const archived = $derived(data.gallery.status === 'archived');
	const pickedSet = $derived(new Set(picked));
	const toggle = (id: string) =>
		(picked = pickedSet.has(id) ? picked.filter((x) => x !== id) : [...picked, id]);

	const submit: SubmitFunction = ({ action }) => {
		busy = true;
		const pics = action.search === '?/pictures';
		return async ({ result, update }) => {
			busy = false;
			if (result.type === 'success') {
				const d = result.data as Shape;
				if (d?.message) toast.show({ message: d.message, tone: 'ok' });
				if (action.search === '?/makeLink') await update({ reset: false });
				else await invalidateAll();
				if (pics) picked = [...picked];
			} else if (result.type === 'failure') {
				toast.show({
					message: (result.data as Shape)?.message ?? 'That did not work.',
					tone: 'error'
				});
			} else await update();
		};
	};

	async function copy(text: string) {
		try {
			await navigator.clipboard.writeText(text);
			toast.show({ message: 'Link copied.', tone: 'ok' });
		} catch {
			toast.show({ message: 'Could not copy. Select the link and copy it.', tone: 'info' });
		}
	}
	const day = (iso: string) => iso.slice(0, 10);
</script>

<svelte:head><title>Edit {data.gallery.title}</title></svelte:head>

<div class="page-wrap">
	<PageHeader
		title="Edit gallery"
		back={{ href: `/my/galleries/${data.gallery.id}`, label: data.gallery.title }}
		status={`Shared with: ${data.gallery.audience}`}
	/>

	<div class="stack">
		<div class="main">
			<Card title="Pictures" level={2} figure={`${picked.length} in this gallery`}>
				<form method="GET" class="search" role="search">
					<Field id="g-q" label="Search the library" type="search" name="q" value={data.q} />
					<Button type="submit" variant="secondary">Search</Button>
				</form>
				{#if data.pickable.length}
					<ul class="picker" aria-label="Library pictures cleared for use">
						{#each data.pickable as p (p.id)}
							<li>
								<button
									type="button"
									class="pick"
									aria-pressed={pickedSet.has(p.id)}
									aria-label={`${pickedSet.has(p.id) ? 'In gallery' : 'Add'}: ${p.alt}`}
									onclick={() => toggle(p.id)}
								>
									<img src={p.thumb} alt="" loading="lazy" width={p.width} height={p.height} />
									<span class="mark">{pickedSet.has(p.id) ? 'In gallery' : 'Add'}</span>
								</button>
							</li>
						{/each}
					</ul>
				{:else}
					<EmptyState title="No cleared pictures found" kind={data.q ? 'filtered' : 'first'}>
						Only pictures with a release on file, who approved it and a description show here.
					</EmptyState>
				{/if}
				<form method="POST" action="?/pictures" use:enhance={submit} class="save">
					<Hidden fields={{ ids: JSON.stringify(picked) }} />
					<Button type="submit" disabled={busy || archived}>Save pictures</Button>
				</form>
			</Card>
		</div>
		<div class="side">
			<Card title="Details and who sees it" level={2} sem="galleries">
				<form method="POST" action="?/save" use:enhance={submit} class="form">
					<Field id="g-title" name="title" label="Name" bind:value={title} max={80} required />
					<Field
						id="g-note"
						name="note"
						label="Note"
						type="textarea"
						rows={3}
						bind:value={note}
						max={300}
						optional
						hint="One or two lines on what this is for. Never a person's name."
					/>
					<fieldset>
						<legend>Who can open it</legend>
						<p class="muted">Leaders can always open every gallery.</p>
						<Field
							id="g-staff"
							type="checkbox"
							name="shareStaff"
							label="Church staff"
							bind:checked={staff}
						/>
						{#each GALLERY_TEAMS as t (t)}
							<Field
								id={`g-team-${t}`}
								type="checkbox"
								name="teams"
								value={t}
								label={`${TEAM_LABELS[t]} team`}
								bind:checked={teams[t]}
							/>
						{/each}
					</fieldset>
					<div><Button type="submit" disabled={busy || archived}>Save details</Button></div>
				</form>
			</Card>

			<Card title="Share outside the hub" level={2} sem="galleries">
				<p class="muted">
					{#if !data.linksOn}
						Links are not switched on yet.
					{:else if liveLinks}
						{liveLinks === 1 ? 'One link is' : `${liveLinks} links are`} live. Anyone holding one can
						look and download.
					{:else}
						No link is live. Make one for someone with no hub account.
					{/if}
				</p>
				{#if data.linksOn}
					<div class="gap">
						<Button variant="secondary" icon="link" onclick={() => (sharing = true)}>
							Share with a link
						</Button>
					</div>
				{/if}
			</Card>

			<Card title={archived ? 'Put away' : 'Put this gallery away'} level={2}>
				<p class="muted">
					{archived
						? 'This gallery is put away: only leaders can see it.'
						: 'It disappears for everyone but leaders and its links turn off. Nothing is deleted.'}
				</p>
				<form method="POST" action={archived ? '?/unarchive' : '?/archive'} use:enhance={submit}>
					<Button type="submit" variant="secondary" disabled={busy}>
						{archived ? 'Bring it back' : 'Put it away'}
					</Button>
				</form>
			</Card>
		</div>
	</div>
</div>

<Sheet
	bind:open={sharing}
	title="Share with a link"
	subtitle="For someone with no hub account. They can look and download, nothing else."
	side="right"
>
	<div class="share">
		{#if !data.linksOn}
			<p class="muted">Links are not switched on yet.</p>
		{:else}
			<p class="muted">
				Anyone with the link can look at the pictures and download them, until it expires or you
				turn it off. It cannot change anything.
			</p>
			<form method="POST" action="?/makeLink" use:enhance={submit} class="form">
				<Field
					id="l-label"
					name="label"
					label="Who is it for?"
					bind:value={label}
					max={60}
					optional
					hint="Only you see this."
				/>
				<Field
					id="l-days"
					label="Lasts"
					type="select"
					bind:value={days}
					name="days"
					options={data.linkDays.map((d) => ({ value: String(d), label: `${d} days` }))}
				/>
				<div><Button type="submit" disabled={busy || archived}>Make a link</Button></div>
			</form>
			{#if f?.link}
				<div class="fresh" role="status">
					<code>{f.link}</code>
					<Button variant="secondary" size="sm" onclick={() => copy(f!.link!)}>Copy link</Button>
				</div>
			{/if}
			{#if data.links.length}
				<ul class="plain">
					{#each data.links as l (l.id)}
						<li>
							<span>
								{l.label || 'Link'}
								<span class="muted">
									· made {fmtAgo(l.createdAt)} ·
									{l.revokedAt ? 'turned off' : l.live ? `until ${day(l.expiresAt)}` : 'expired'}
								</span>
							</span>
							{#if l.live}
								<form method="POST" action="?/revokeLink" use:enhance={submit}>
									<input type="hidden" name="link" value={l.id} />
									<Button type="submit" variant="quiet" size="sm">Turn off</Button>
								</form>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
	</div>
</Sheet>

<style>
	.stack,
	.main,
	.side {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--gutter);
		align-content: start;
		min-width: 0;
	}
	/* From 1024px the pictures take the width and the settings sit in a column beside them. */
	@media (min-width: 1024px) {
		.stack {
			grid-template-columns: minmax(0, 1fr) minmax(18rem, 24rem);
			align-items: start;
		}
	}
	.gap {
		margin-top: var(--s-3);
	}
	.share {
		display: grid;
		gap: var(--s-4);
	}
	.form {
		display: grid;
		gap: var(--s-4);
		max-width: 36rem;
	}
	fieldset {
		border: 0;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	legend {
		font-weight: var(--w-semi);
		padding: 0;
	}
	.muted {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.search {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--s-3);
		margin-bottom: var(--s-4);
	}
	.picker {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 8rem), 1fr));
		gap: var(--s-2);
	}
	.pick {
		position: relative;
		display: block;
		width: 100%;
		aspect-ratio: 1;
		padding: 0;
		border: 0;
		border-radius: var(--r-sm);
		overflow: hidden;
		background: var(--sf2);
		cursor: pointer;
		box-shadow: var(--ring);
	}
	.pick[aria-pressed='true'] {
		box-shadow: var(--ring-acc);
	}
	.pick img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}
	.mark {
		position: absolute;
		inset: auto var(--s-1) var(--s-1) auto;
		padding: var(--s-h) var(--s-2);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.save {
		margin-top: var(--s-4);
	}
	.fresh {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
		margin-top: var(--s-4);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.fresh code {
		flex: 1 1 14rem;
		overflow-wrap: anywhere;
		font-size: var(--t-sm);
	}
	.plain {
		list-style: none;
		margin: var(--s-4) 0 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.plain li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: 44px;
	}
</style>
