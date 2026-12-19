// Which of the frame's side panels is open (docs/DESIGN.md "Frame", "The right rail"). The rail opens
// them from 1024px and the person menu opens To-dos on a phone; `frame/FramePanels.svelte` draws
// them, once. Help is the tours sheet (`tourStore.helpOpen`) and alerts are the bell's own
// (`notices/NoticeBell.svelte`). 'service' is the service page's own panel
// (`service/ServicePanel.svelte`): one value for all of them, so two are never open together.
class FramePanels {
	open = $state<'todos' | 'chat' | 'service' | null>(null);
}

export const framePanels = new FramePanels();
