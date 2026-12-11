// Everything the formatted editor needs from ProseMirror, in one module that RichBody loads on
// demand (`import('#lib/editor/rich/kit.js')`), so ProseMirror (about 64 KB gzipped) is never in a
// page's first download (docs/PERFORMANCE.md "Bundles"). Toolbars name a command through the kit
// (`(k) => k.toggleBold`), never by importing commands.ts themselves: that would pull it all back in.
export * from './view.js';
export * from './commands.js';
export { loadMarkdown, saveMarkdown, savesFaithfully, type Loaded } from './roundtrip.js';
export { schema } from './schema.js';

/** The kit itself, as RichBody hands it to a command. */
export type Kit = typeof import('./kit.js');
