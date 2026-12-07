# Code Impact

Lightweight change-impact helper for VS Code.

Place your cursor on a function or identifier and instantly see where it is used across your project — without leaving your editor.

## Features

- **Side panel** — Grouped by file, with the current file marked. Click any line to jump to it.
- **Hover bubble** — Contextual impact summary that appears when you hover over an identifier.
- **Status bar** — Shows a live match count for the current selection.
- **Right-click command** — “Show Impact” available in the editor context menu.
- **Settings** — Control max results, matches per file, and which file patterns to search.
- **Smart matching** — Ignores comments and strings. Uses word boundaries.

## How to Use

1. Open a project in VS Code.
2. Place your cursor on a function or identifier (at least 3 characters).
3. Check the **Impact** panel in the Activity Bar, or hover over the identifier.
4. Click any result to jump to that location.

## Settings

| Setting | Default | Description |
|---------|---------|-------------|
| `codeImpact.maxResults` | 20 | Maximum total results to show |
| `codeImpact.maxPerFile` | 5 | Maximum matches per file |
| `codeImpact.filePatterns` | `["**/*.cs"]` | Glob patterns to search |

## Installation

### From VSIX
1. Download the latest `.vsix` from the [Releases](https://github.com/landotakman1/code-impact/releases) page.
2. In VS Code: `Ctrl+Shift+P` → **Extensions: Install from VSIX...**
3. Select the downloaded file.

### Development
```bash
git clone https://github.com/landotakman1/code-impact.git
cd code-impact
npm install
```
Then press `F5` in VS Code to launch the Extension Development Host.

## Known Limitations

Matching is currently based on word-boundary regex. Identically named identifiers in different contexts (e.g., a field and a type both named `ItemDictionary`) will both appear. Full semantic disambiguation is planned for a future version.

## License

MIT