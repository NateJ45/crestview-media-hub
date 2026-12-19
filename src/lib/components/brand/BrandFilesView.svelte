<script lang="ts">
	// The brand kit's files, a section under the editor of a list that has a File field: add a logo,
	// template or example picture, then pick it from the field above at once. Putting a file away never
	// deletes it. Uploaded pictures lose their location first; nothing here is a photo of the team
	// (logos and templates only). Nothing here reloads the page or the list above: only the shelf is
	// re-read, so words typed in the list are kept. Actions: fileUpload, fileArchive, fileUnarchive.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { menuAction } from '#lib/forms/enhance.js';
	import { contextMenu, linkMenu } from '#lib/components/ui/context-menu.svelte.js';
	import { Button, Card } from '#lib/components/ui/index.js';
	import { BRAND_ACCEPT, brandFileHref } from '#lib/brand.js';
	import { toast } from '#lib/toast.svelte.js';

	type BrandFile = { id: string; name: string; bytes: number };
	let { files, archived }: { files: BrandFile[]; archived: BrandFile[] } = $props();
	let busy = $state(false);
	let picker = $state<HTMLInputElement | null>(null);

	const size = (n: number) =>
		n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`;

	const submit: SubmitFunction = () => {
		busy = true;
		return async ({ result, update }) => {
			busy = false;
			if (result.type === 'success') {
				toast.show({ message: String(result.data?.message ?? 'Done.'), tone: 'ok' });
				if (picker) picker.value = '';
				await invalidateAll();
			} else if (result.type === 'failure') {
				toast.show({
					message: String(result.data?.message ?? 'That did not work.'),
					tone: 'error'
				});
			} else await update();
		};
	};
</script>

<div id="files" class="stack">
	<Card title="Add a file" level={2} sem="brand">
		<form
			method="POST"
			action="?/fileUpload"
			enctype="multipart/form-data"
			use:enhance={submit}
			class="row"
		>
			<label class="grow">
				<span class="lbl">
					File (PNG, JPG, WebP, SVG, PDF, ZIP, Word, PowerPoint or Excel, up to 20 MB)
				</span>
				<input bind:this={picker} type="file" name="file" accept={BRAND_ACCEPT} required />
			</label>
			<Button type="submit" disabled={busy}>{busy ? 'Adding' : 'Add file'}</Button>
		</form>
	</Card>

	<Card title="Files" level={2} figure={files.length}>
		{#if files.length}
			<ul class="plain">
				{#each files as f (f.id)}
					<li
						use:contextMenu={() =>
							linkMenu(f.name, brandFileHref(f.id), [
								{
									label: 'Put away',
									icon: 'archive',
									onselect: () => menuAction('?/fileArchive', { id: f.id })
								}
							])}
					>
						<div>
							<a class="tap-hit" href={brandFileHref(f.id)}>{f.name}</a>
							<span class="muted"> · {size(f.bytes)}</span>
						</div>
						<form method="POST" action="?/fileArchive" use:enhance={submit}>
							<input type="hidden" name="id" value={f.id} />
							<Button type="submit" variant="quiet" size="sm">Put away</Button>
						</form>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="muted">Nothing uploaded yet.</p>
		{/if}
	</Card>

	{#if archived.length}
		<Card title="Put away" level={2} figure={archived.length}>
			<ul class="plain">
				{#each archived as f (f.id)}
					<li
						use:contextMenu={() => ({
							label: f.name,
							groups: [
								[
									{
										label: 'Bring back',
										icon: 'history',
										onselect: () => menuAction('?/fileUnarchive', { id: f.id })
									}
								]
							]
						})}
					>
						<span>{f.name}</span>
						<form method="POST" action="?/fileUnarchive" use:enhance={submit}>
							<input type="hidden" name="id" value={f.id} />
							<Button type="submit" variant="quiet" size="sm">Bring back</Button>
						</form>
					</li>
				{/each}
			</ul>
		</Card>
	{/if}
</div>

<style>
	/* Under the list it belongs to, as the history below it. */
	#files {
		margin-top: var(--s-4);
	}
	.stack {
		display: grid;
		gap: var(--gutter);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--s-3);
	}
	.grow {
		flex: 1 1 18rem;
		display: grid;
		gap: var(--s-1);
	}
	.lbl {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.plain {
		list-style: none;
		margin: 0;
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
	.plain li > div {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.plain li > form {
		flex: none;
	}
	.muted {
		color: var(--ink2);
		font-size: var(--t-sm);
		white-space: nowrap;
	}
</style>
