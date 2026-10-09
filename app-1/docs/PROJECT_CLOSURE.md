# Project closure workflow

Project closure is recorded in the existing `project_stage_data` JSON under the
`aftercare` stage, as `aftercare.closure`. It does not overwrite general project
notes or delete the project.

The closure record contains the result (`work_completed` or `deal_not_concluded`),
whether future cooperation is possible, a required explanation, an optional
follow-up date, the timestamp, and the closing user's name.

- **Possible future cooperation:** retain the normal outcome column (Completed
  or Cancelled), mark the card as “Связаться позже”, and make it discoverable
  through the Kanban filter.
- **No future cooperation:** move the project to the dedicated **Архив** column.
- **Archive:** does not contribute tasks to the active task pool or operational
  funnel and is read-only for ordinary editors. Completed and cancelled projects
  continue to use their existing access rules.

The close action is intentionally behind the project actions menu and requires
an explicit outcome, cooperation choice, and reason before saving.
