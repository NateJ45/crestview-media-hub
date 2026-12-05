# Sunday content prep (2026-12-04)

Three linked gaps found in the comparison with Planning Center and Subsplash: knowing what is
preached when, getting the pieces in from the preacher on time, and running the pre-service loop.
All hub only: no email, no push, nothing to the Sheet.

## Built

1. Sermon series calendar: `prep_series`, `/admin/prep/series` (`prep.manage`), `/my/series` (`prep.read`).
2. What we need for a Sunday: `prep_needs`, `/admin/prep`, the `prep` row in Needs you.
3. Announcement loop: `prep_slides`, `/admin/prep/loop` (`loop.manage`), player `/loop` (`loop.view`),
   ZIP at `/admin/prep/loop/zip`.

Rules and flows: docs/REFERENCE.md "Sunday prep". Look and layout: DESIGN.md "Sunday prep".

## Left for later

- A link from a Sunday to its Planning Center plan, once the Planning Center read lands (never a
  dependency).
- Series art status feeding a Needs you row (art due soon): not asked for, easy to add as another
  `prep` kind.
- A "now playing" cue from the live run to the loop (the loop is a plain player today).

## Design references

Picked from the local UI catalogue and recorded in the PR: content calendars and deadline
checklists. Patterns borrowed, never a clone of one product.
