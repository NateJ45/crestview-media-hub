// Shared by Closing (which sets it) and Dock (which reads it): true while the footer's site
// index is on screen or already scrolled past, so the Dock steps out of the way of the poster.
export const dockState = $state({ hidden: false });
