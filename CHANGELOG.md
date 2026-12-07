# Changelog

All notable changes to the Code Impact extension will be documented in this file.

## [0.0.3] - 2026-12-07

### Added
- Results are now grouped by file in the side panel
- Current file is clearly marked with “(current)”
- Status bar item that shows a live match count for the currently selected identifier
- New setting `codeImpact.maxPerFile` (limits how many matches are shown per file)
- New setting `codeImpact.filePatterns` (lets you control which file types are searched)
- Improved empty states (“No selection” and “No other matches found”) with clearer guidance

### Changed
- Hover bubble now also groups results by file
- Results are sorted so the current file appears first
- Overall panel layout is cleaner and easier to scan

### Known Limitations
- Matching is still based on word-boundary regex. Identically named identifiers in different contexts will both appear. Full semantic analysis is planned for a future version.

## [0.0.2] - 2026-11-26

### Added
- Hover bubble that shows real multi-match results (up to 3 per file) with line numbers and previews
- Smarter matching that ignores comments and strings
- Shared search logic used by both the side panel and the hover
- First-use welcome message to improve discoverability
- Right-click “Show Impact” command in the editor context menu

### Changed
- Side panel now tracks the cursor and updates automatically
- Results show short filename + line number + code preview
- Clicking a result jumps directly to the correct line

## [0.0.1] - 2026-11-19

### Added
- Initial working prototype
- Side panel (Tree View) that lists affected scripts
- Hard-coded example data for early testing
- Basic click-to-jump behavior
- Public GitHub repository with clone and test instructions

---

This extension was developed as part of CMPA 4302 Product Design in Computing Applications II.  
The goal has remained consistent: a lightweight, low-friction way to see change impact without leaving the editor.