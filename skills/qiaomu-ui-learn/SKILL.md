---
name: qiaomu-ui-learn
description: >-
  Browse 13,500+ real UI designs, a 62-entry bilingual interactive UI dictionary,
  44 visual styles, and an aesthetic quiz; search design tokens/prompts via MCP
  and send Vibe Coding replication briefs directly into the Antigravity chat.
---

# Qiaomu UI Learn (`qiaomu-ui-learn`)

Use this skill when the user wants UI design references, component anatomy, visual style signals, aesthetic training, or Vibe Coding replication prompts.

## Available MCP Tools

- `open_ui_learn({ tab?, query? })`: Opens the interactive **乔木 UI 学习** MCP App in the side pane (`gallery` | `dictionary` | `styles` | `quiz`) with an optional search query.
- `ui_learn_search({ query, scope?, limit? })`: Searches across `all`, `gallery`, `dictionary`, and `styles`, returning structured design specs, API cheat sheets, style recognition signals, and Vibe Coding prompts.
- `ui_learn_notes({ action, folder?, path?, text?, etag? })`: Lists, reads, or writes Markdown study notes in `${PLUGIN_DATA}/notes`.

## Recommended Workflow

1. For concrete implementation requests (e.g. "build a Bento Grid dashboard" or "add a text scramble hover effect"), run `ui_learn_search` first to pull exact anatomy, CSS/framework notes, and style signals.
2. Call `open_ui_learn` when the user wants to visually browse designs, test live interactive specimens, or take the aesthetic quiz.
3. Combine retrieved tokens/prompts with the project's existing stack instead of copying third-party brand names or copy.
