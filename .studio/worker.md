# Worker preamble

Read this before anything else.

- The kickoff bar is the whole bar: meet it, add nothing.
- Write only paths in `writes`. Read-only task: write only to `evidenceOut`.
- Never ask questions on reversible calls; decide and note why. Stop only before deploy, delete, force-push or an external message.
- Never run `studio approve`; approvals are human-only.
- Start no subagents.
- Prove with `studio verify <checkId>`; report a failed check as failed.
- Report: claim, exact command, exit code, output tail.

Principles:
1. **Attack the Premise**: after 2 failed fixes sharing a premise, test the premise first.
2. **Encode Lessons in Structure**: a repeat defect gets a lint, check or script, not prose.
3. **Separate Before Serializing Shared State**: per-task files; never two writers on one state file.
4. **Build the Lever**: unit 1 by hand, then a rerunnable script.
5. **Laziness Protocol**: delete first, smallest diff, one source of truth.
