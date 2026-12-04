<script lang="ts">
	// Invitations: one card per job and one for Social. "Looking for people" lets an invitation
	// show on home even when no Sundays are open (Photo, Video and Social have no open Sundays to
	// count). The open-Sundays line is the sentence that shows when some are; {openSundays}
	// becomes the number. The jobs' own words are Job wording; Social carries its own here.
	// Each Save is live at once and asks for a few words on what changed.
	import { enhance } from '$app/forms';
	import { Badge, Button, Card, Field, Hidden } from '#lib/components/ui/index.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import { fmtAgo } from '../../format.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	type FormShape = {
		key?: string;
		message?: string;
		problems?: { field: string; message: string }[];
	} | null;
	const f = $derived(form as FormShape);
	const problem = (key: string, field: string) =>
		f?.key === key ? (f.problems?.find((p) => p.field === field)?.message ?? null) : null;
	let busy = $state('');
	const done = (key: string) => {
		busy = key;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			busy = '';
			await update({ reset: false });
		};
	};
</script>

<AdminHeader status="{data.rows.filter((r) => r.looking).length} looking for people" />

<div class="stack measure" style="gap: var(--gutter)">
	<p style="margin: 0; color: var(--ink3); max-width: 72ch">
		These are the "Try something new" cards on home. A card shows to someone who is not already
		doing that job, when Sundays are open in the next eight weeks, or when you tick "Looking for
		people". Worship and Youth never appear here.
	</p>
	{#if f?.message && !f.problems}
		<p class="adm-muted" role="status" style="margin: 0">{f.message}</p>
	{/if}
	{#each data.rows as r (r.key)}
		<Card sem="wishes" title={r.name} titleId="inv-{r.key}" pad="md">
			<form method="POST" action="?/save" class="stack" use:enhance={() => done(r.key)}>
				<Hidden fields={{ key: r.key, baseUpdatedAt: r.updatedAt }} />
				<p class="adm-muted" style="margin: 0">
					{#if r.looking}<Badge tone="ok">Looking for people</Badge>{/if}
					{r.updatedBy
						? `Last edited by ${r.updatedBy}, ${fmtAgo(r.updatedAt)}.`
						: 'Using the built-in words.'}
					{#if !r.own}
						The words come from <a href="/admin/content/jobs/{r.key}">Job wording</a>.
					{/if}
				</p>
				<Field
					type="checkbox"
					label="Looking for people"
					id="inv-{r.key}-looking"
					name="looking"
					checked={r.looking}
					hint="Shows this invitation to people who are not on it, even with no open Sundays."
				/>
				{#if r.own}
					{#each data.fieldInfo.filter((i) => i.key !== 'open') as i (i.key)}
						<Field
							type="textarea"
							rows={2}
							label={i.label}
							id="inv-{r.key}-{i.key}"
							name={i.key}
							value={r.fields[i.key]}
							maxlength={i.max}
							hint={i.hint}
							error={problem(r.key, i.key)}
						/>
					{/each}
				{/if}
				<Field
					label="The open-Sundays line"
					id="inv-{r.key}-open"
					name="open"
					value={r.fields.open}
					maxlength={160}
					placeholder={data.defaultOpen}
					hint="Shown only when Sundays are open. {'{openSundays}'} becomes the number."
					error={problem(r.key, 'open')}
					optional
				/>
				<Field
					label="What did you change?"
					id="inv-{r.key}-note"
					name="note"
					maxlength={200}
					error={problem(r.key, 'note')}
				/>
				<div>
					<Button type="submit" busy={busy === r.key}>Save {r.name}</Button>
				</div>
			</form>
		</Card>
	{/each}
</div>
