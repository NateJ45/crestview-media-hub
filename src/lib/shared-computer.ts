// "This is a shared computer": the header the hub's own sign-in calls send when the box is ticked.
// Here, not in the server module, so the sign-in page can send it on a passkey sign-in too.
export const SHARED_HEADER = 'x-cv-shared-computer';
