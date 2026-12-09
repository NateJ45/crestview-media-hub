// Seeds the checklist documents from the fixture's Sheet copy, the way the one-time import
// did live: readers see published checklist documents only (listChecklists).
import { importFromSheet } from './checklist-docs';

export function seedChecklists(db: D1Database) {
	return importFromSheet(db, 'Import', new Date('2026-11-01T12:00:00Z'));
}
