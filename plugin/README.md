# Inkpress

Hand-drawn riso-print teaching visuals (`still` PNG, `slide` PPTX, live `html`, scrolling `page`, `video` MP4). The picture explains; text only names things. Needs Node >= 22.13 and Google Chrome (plus `ffmpeg` for video); zero npm install.

- **Discovery & checks:** `ink catalog --intent "<topic>" --compact` | `ink catalog --inspect <target>` | `ink catalog --scaffold <slot|film> --name <id>` | `ink catalog --budget-check <file>` | `cards/index.md`.
- **Core commands:** `ink pick` -> `ink card <name>` -> `ink init` (`--form`, `--recipe`, `--slot`, `--tour`) -> `ink check` -> `ink build` -> `ink keep`.
- **Looks & palettes:** `plate` (paper sheet) and `poster` (full bleed) in `rose` (light) or `night` (dark). Set defaults with `ink profile --set mode=eco|standard|premium look=... pal=...`.
- **Forms (11):** `plot`, `tree`, `flow`, `dist`, `table`, `matrix`, `vectors`, `equation`, `scale`, `whole`, `blocks`.
- **Host embedding:** see `skills/ink/HOSTS.md` (and `ink-lesson` / `ink-motion` for interactive/animated lessons, or `ink-audio` / `--audio` for voice narration and audio summaries).
