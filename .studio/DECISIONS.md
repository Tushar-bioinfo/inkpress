# Decisions

<!--
Append-only log. Never edit or delete an earlier entry; supersede it with a new one.
`studio guard north-star check` fails if any earlier byte of this file changes.
Number entries in order: DEC-001, DEC-002, ...
-->

## [YYYY-MM-DD] DEC-NNN: <Title>

**Context:** <What forced a choice. Link the task id, finding or cap that raised it.>

**Decision:** <What was chosen, in one or two sentences.>

**Alternatives:** <Options considered and why each lost.>

**Reversible?** <Yes / No, and what undoing it would cost.>

## [2026-11-29] DEC-001: Overprint is the only look

**Context:** The owner saw ten looks and picked B Overprint most (see `atelier/fable/TASTE.md`). Keeping several looks in one plugin would split the guide and the kit.

**Decision:** The plugin draws in Overprint only. Lab Notebook and the other eight looks are dropped from the plugin.

**Alternatives:** Keep Lab Notebook as a second look in the plugin: lost, because one look keeps the guide short and the kit small.

**Reversible?** Yes. The other looks stay as samples outside the plugin; adding one back means new kit code and guide text.

## [2026-11-29] DEC-002: Voiced video with one centred focus that moves

**Context:** The owner said the early pages had too much text for a video with audio (their words are in `atelier/fable/TASTE.md`): "text needs to be minimal, centered focus on a scene, equation, or whatever is preferred instead of having too much going on a page".

**Decision:** Every film is a video with voice. One centred focus at a time, and the focus moves from part to part. Text on screen is minimal: names and numbers only.

**Alternatives:** Text-rich pages that explain on their own: lost, because the voice does that job and the owner rejected crowded pages three times.

**Reversible?** Yes, but it would undo the form the owner accepted.

## [2026-11-29] DEC-003: A guide, not a rule book

**Context:** The owner: "agents were locked in previouslyy due to so many rules etc that the output felt off". On weaker models the owner said: "i dont want to make the plugin bad and noisy for the good models".

**Decision:** The plugin has one short guide for all models. Lint fails only on objective defects (cut, overlapping or unreadable text; digits in narration; broken names). Taste is a hint, never a block. No extra rules are added to carry weaker models.

**Alternatives:** A fuller guide with more rules, or a separate guide for weaker models: lost, because rules made the output feel off and would cost the strong models.

**Reversible?** Yes. Rules can be added later, but each one must replace an old one to keep the guide under its line limit.

## [2026-11-29] DEC-004: No file-size limit on videos

**Context:** The owner: "we may have to get rid of this size limit , dont want it to cause issues on the quality of the vids." The evidence `atelier/probe-spread/size-cap-before-after.png` shows that the size cap smeared the paper grain.

**Decision:** Builds have no file-size limit by default. Picture quality comes first. The `--max-mb N` option stays for a build that needs a cap.

**Alternatives:** Keep a fixed cap: lost, because it visibly harmed the picture.

**Reversible?** Yes. A default cap could come back through `--max-mb`.

## [2026-11-29] DEC-005: Night theme as an option

**Context:** The owner asked to keep a dark theme selectable.

**Decision:** The plugin has a night theme: `--theme night` on the command line, or the film field `theme: 'night'`. The owner's verdict on the sample `atelier/probe-spread/night-before-after.png` is still open.

**Alternatives:** Day theme only: lost, because the owner asked for the dark theme to stay selectable.

**Reversible?** Yes. If the owner says no to the sample, the option can be removed.

## [2026-11-29] DEC-006: Cloud build option

**Context:** The owner: "make use of /cloud-render", with the pace "Medium, 12 tasks".

**Decision:** `fable build <id> --cloud` renders the frames in Google Cloud Run. It is paid compute, so it runs only when the owner asks. Measured: the four films took 7 to 9 minutes each at 12 tasks.

**Alternatives:** Local builds only: kept as the default; the cloud option is added beside it, not in its place.

**Reversible?** Yes. The option can be removed without touching local builds.

## [2026-11-29] DEC-007: Freeze v1 and change the plugin only on topic branches

**Context:** The owner on 2026-11-29: "what we have currently is already very good but needs more"; "make sure we have our plugin/engine locked and we make changes to it on another branches from here".

**Decision:** Tag `fable-v1` on `fable/plugin`. `fable/plugin` is the stable line; every change goes on a `fable/<topic>` branch and merges only after `studio gate --decision merge-stable` passes, with a new tag after each merge. The cold-run tool-call bar is set to 30: seven measured runs used 12 to 27 tool calls, and the earlier draft said 25 before any measurement. The draft decisions `scene1-signoff` and `guide-style` are removed from the manifest, because the owner's words settled them (DEC-003, and "very good work on the additions").

**Alternatives:** Keep working directly on `fable/plugin`: lost, because the owner asked for a locked plugin with changes on other branches.

**Reversible?** Yes. Tags and branches stay, so any earlier state can be restored.

## [2026-11-29] DEC-008: Reference folder; old exploration removed

**Context:** The owner: "instead of mentioning sprint 6 etc, bring all stuff /copies into this branch as a separate folder, engine etc. and mention those instead. dont want noise or old redundancies."

**Decision:** Every source Fable was derived from now sits in `reference/`, and the docs that sessions read name those paths. The tracked files of `atelier/fable/` are removed from the branch; they stay at tag `fable-v1`. The taste notes `atelier/fable/TASTE.md`, named in DEC-001 and DEC-002, are now `reference/taste.md`. This change was merged into `fable/plugin` at the owner's direct request in the pack-up session, with the plugin folder byte-identical to `fable-v1`. It did not pass the `merge-stable` gate, because that gate needs the owner's `studio approve`.

**Alternatives:** Keep citing "sprint 6" by name: lost, because a new session cannot find it in the branch.

**Reversible?** Yes. Any removed file can be read with `git show fable-v1:<path>`.

## [2026-11-29] DEC-009: Root Inkpress files removed from the Fable branch

**Context:** The coordinator asked: "Should I also remove the Inkpress files at the branch root". The owner answered "yes" and later "alright commit & push all". Those files were a different Inkpress version from the one Fable was derived from; that copy is `reference/source-engine/`.

**Decision:** The 595 tracked root files are removed from `fable/plugin`. The kept folders and files are `plugin-fable/`, `reference/`, `atelier/`, `.studio/`, `AGENTS.md`, `CLAUDE.md` and `.gitignore`. `plugin-fable/` is byte-identical to `fable-v1`. This change was merged at the owner's direct request without the `merge-stable` gate, because that gate needs the owner's `studio approve`.

**Alternatives:** Keep them read-only (the state before): lost, because they are noise for a Fable session and are not the version Fable came from.

**Reversible?** Yes. List them with `git ls-tree -r fable-v1` and read any file with `git show fable-v1:<path>`. The cost: this branch can no longer be merged into `main` as a whole. Only the `plugin-fable/` folder can be copied.

## [2026-12-14] DEC-010: One stable line, `main`; releases are tags

**Context:** The owner asked to fold the many fable branches into one main branch that holds the latest Fable video and Fable lecture, push it to GitHub, and remove the complexity. The installed skills already ran the newest code (they point at release copies under `~/.fable/releases/v4.2` and `~/.fable-lecture/releases/v1`), so the branch layout had drifted from what was in use.

**Decision:** `main` now contains `fable/focus-plate` (Fable video v4.2), `fable/lecture` (Fable lecture v1 + fable-team) and the earlier `main` commit (recorded with the `ours` strategy, so the old Inkpress engine change lives in history only). `plugin-fable/`, `plugin-fable-lecture/` and `personal-skills/fable-team/` are byte-identical to the installed releases. The branches `fable/plugin`, `fable/focus-plate`, `fable/lecture` and `fable/kokoro-say` are replaced by tags (`fable-v3`, `fable-video-v4.1`, `fable-video-v4.2`, `fable-lecture-v1`, `archive/kokoro-say`; `fable-v1` and `fable-v4` stay). Twenty older merged branches were deleted the same day; a git bundle of them is in the owner's Box archive. `NORTH-STAR.md` still names `fable/plugin` until the owner re-locks it; this decision supersedes that line and DEC-007's branch name.

**Alternatives:** Keep `fable/plugin` as the stable line and fast-forward it: lost, because the owner asked for one main branch.

**Reversible?** Yes. Every old tip is a tag or in the bundle; `git branch fable/plugin fable-v4` restores the old base.
