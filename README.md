# Code Impact

Lightweight change-impact helper for VS Code.  
Select a function or word and see other files and lines that reference it.

## Features (v0.0.2)
- Side panel that updates as you move the cursor
- Hover bubble with richer previews and clickable results
- Persistent status bar item (“Impact”) for quick access
- First-use welcome message with usage hints
- Right-click “Show Impact” command
- Improved word-boundary matching that ignores comments and string literals
- Shows more results per file with line previews
- Configurable max results
- Click any result to jump directly to that line

## Installation
1. Download the latest `.vsix` from the [Releases](https://github.com/landotakman1/code-impact/releases).
2. In VS Code, open the Extensions view (`Ctrl+Shift+X`).
3. Click the `...` menu → **Install from VSIX…**
4. Select the `code-impact-0.0.2.vsix` file.
5. Reload VS Code when prompted.

## Usage
- Place your cursor on a function or word → the Impact panel and status bar update automatically.
- Hover over a function to see a floating list with previews.
- Right-click a word → **Show Impact**.
- Click the status bar “Impact” item or any result to jump to that location.

## Settings
Search for “Code Impact” in VS Code settings to adjust the maximum number of results.

## Current Status
Prototype (v0.0.2). Built for CMPA 4302. Focused on C# / Unity projects.
More features coming soon.