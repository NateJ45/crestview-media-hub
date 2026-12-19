<script lang="ts">
	// The coordinators' list of documents a volunteer flagged as out of date: open it, or say it
	// is still right (which stamps its "Checked" date). Nothing is emailed or deleted.
	import { busyEnhance, menuAction } from '#lib/forms/enhance.js';
	import { Button, Card, ListRow } from '#lib/components/ui/index.js';
	import { libraryHref } from '#lib/library.js';

	let {
		flags,
		action = '?/stillRight'
	}: {
		flags: { docId: string; title: string; count: number; notes: string[] }[];
		/** The page's own action for "It is still right" (Academy editing names it apart). */
		action?: string;
	} = $props();

	const words = (n: number) => `${n} ${n === 1 ? 'flag' : 'flags'}`;
</script>

{#if flags.length}
	<Card
		tour="library-flags"
		sem="needs"
		title="Flagged as out of date"
		figure={flags.length}
		figureTone="warn"
		pad="flush"
	>
		<ul class="ui-list">
			{#each flags as f (f.docId)}
				<ListRow
					title={f.title}
					meta={[words(f.count), ...f.notes].join('. ')}
					href={libraryHref(f.docId)}
					menu={() => ({
						label: f.title,
						groups: [
							[
								{
									label: 'It is still right',
									icon: 'check',
									onselect: () => menuAction(action, { id: f.docId })
								},
								{ label: 'Edit', icon: 'edit', href: `/admin/wiki/library/${f.docId}` }
							]
						]
					})}
				/>
				<li class="act">
					<form method="POST" {action} use:busyEnhance={{ toast: true }}>
						<input type="hidden" name="id" value={f.docId} />
						<Button type="submit" size="sm" variant="secondary" icon="check">
							It is still right<span class="visually-hidden">: {f.title}</span>
						</Button>
					</form>
					<Button size="sm" variant="quiet" href="/admin/wiki/library/{f.docId}">
						Edit<span class="visually-hidden"> {f.title}</span>
					</Button>
				</li>
			{/each}
		</ul>
	</Card>
{/if}

<style>
	.act {
		display: flex;
		gap: var(--s-2);
		padding: 0 var(--s-4) var(--s-3);
	}
	.act form {
		display: contents;
	}
</style>
