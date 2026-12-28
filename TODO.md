# Budget Buddy — To-Do List (Completed)

Created: 2026-12-27 · Completed: 2026-12-27

- [x] **Check the Recurring Expenses screen** (`/profile/recurring-expenses`)
  - Added expected monthly total summary card, Payment Method support, 1-click "Log for {Month}" button (`logRecurringExpenseForMonth`), inline "Edit actual" & Confirm modal with full-width calculator, `Other`-last category sorting, and full EN/ES support.
- [x] **Add desktop hover tooltips to every button** (PC / desktop view)
  - Created viewport-clamped, desktop-only `<Tooltip>` (`(hover: hover) and (pointer: fine)` so touch devices never get stuck popups), added `tooltip` prop to `<Button>`, and wired bilingual (`EN`/`ES`) hover tooltips across all navigation, header, modal, quick-action, tab, chart toggle, and CRUD buttons.
- [x] **Audit all modals / pop-ups for text width & wrapping**
  - Upgraded `Modal` (`break-words` titles/subtitles, responsive mobile padding, `overflow-x-hidden`), upgraded `HelpTip` to fixed viewport-clamped positioning so tooltips never clip inside modals/cards, widened Recurring modals to `size="md"` with full-width calculator keypads, made Transaction Detail rows wrap cleanly, stacked Budget Wizard Step 5 summary cards on mobile, and ensured all Upgrade/Delete/Tutorial/Exchange Rate pop-ups adapt cleanly on mobile and desktop.
