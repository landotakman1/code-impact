const vscode = require('vscode');

let currentWord = 'none';
let treeDataProvider;
let statusBarItem;
let lastMatchCount = 0;

function activate(context) {
  const hasSeenWelcome = context.globalState.get('codeImpact.hasSeenWelcome', false);
  if (!hasSeenWelcome) {
    vscode.window.showInformationMessage(
      'Code Impact is ready! Place your cursor on a function or identifier to see where it is used. Open the Impact panel or hover for details.',
      'Got it',
      'Open Impact Panel'
    ).then(selection => {
      if (selection === 'Open Impact Panel') {
        vscode.commands.executeCommand('impactView.focus');
      }
    });
    context.globalState.update('codeImpact.hasSeenWelcome', true);
  }

  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.text = '$(list-tree) Impact';
  statusBarItem.tooltip = 'Code Impact – click to focus panel';
  statusBarItem.command = 'impactView.focus';
  statusBarItem.show();
  context.subscriptions.push(statusBarItem);

  treeDataProvider = new ImpactProvider();
  vscode.window.registerTreeDataProvider('impactView', treeDataProvider);

  const hoverProvider = vscode.languages.registerHoverProvider(
    { pattern: '**/*.{cs,js,ts,jsx,tsx,py,java,cpp,h,hpp}' },
    {
      async provideHover(document, position) {
        const wordRange = document.getWordRangeAtPosition(position);
        if (!wordRange) return;
        const word = document.getText(wordRange);
        if (word.length < 3) return;

        const matches = await findMatches(word, document.uri);
        if (matches.length === 0) {
          return new vscode.Hover(`**Impact:** No other matches for \`${word}\``);
        }

        const md = new vscode.MarkdownString();
        md.appendMarkdown(`**Impact: ${word}** (${matches.length} location${matches.length === 1 ? '' : 's'})\n\n`);
        const byFile = groupByFile(matches);
        for (const [file, locs] of Object.entries(byFile)) {
          const isCurrent = locs[0].isCurrent;
          md.appendMarkdown(`**${file}${isCurrent ? ' (current)' : ''}**\n`);
          locs.slice(0, 5).forEach(loc => {
            const arg = encodeURIComponent(JSON.stringify([loc.uri.toString(), loc.line - 1]));
            md.appendMarkdown(`- [Line ${loc.line}](command:code-impact.openFile?${arg}) — \`${loc.preview}\`\n`);
          });
          md.appendMarkdown('\n');
        }
        md.isTrusted = true;
        return new vscode.Hover(md);
      }
    }
  );
  context.subscriptions.push(hoverProvider);

  vscode.window.onDidChangeTextEditorSelection(event => {
    const editor = event.textEditor;
    if (!editor) return;
    const wordRange = editor.document.getWordRangeAtPosition(editor.selection.active);
    currentWord = wordRange ? editor.document.getText(wordRange) : 'none';
    treeDataProvider.refresh();
    updateStatusBar();
  });

  context.subscriptions.push(
    vscode.commands.registerCommand('code-impact.openFile', async (uri, line) => {
      if (typeof uri === 'string') uri = vscode.Uri.parse(uri);
      if (uri) {
        const doc = await vscode.workspace.openTextDocument(uri);
        const editor = await vscode.window.showTextDocument(doc);
        if (line !== undefined) {
          const pos = new vscode.Position(line, 0);
          editor.selection = new vscode.Selection(pos, pos);
          editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
        }
      }
    }),
    vscode.commands.registerCommand('code-impact.showImpact', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return;
      const wordRange = editor.document.getWordRangeAtPosition(editor.selection.active);
      if (wordRange) {
        currentWord = editor.document.getText(wordRange);
        treeDataProvider.refresh();
        await vscode.commands.executeCommand('impactView.focus');
      }
    })
  );
}

function updateStatusBar() {
  if (currentWord && currentWord !== 'none' && currentWord.length >= 3 && lastMatchCount > 0) {
    statusBarItem.text = `$(list-tree) Impact: ${lastMatchCount}`;
    statusBarItem.tooltip = `Code Impact: ${lastMatchCount} location${lastMatchCount === 1 ? '' : 's'} for "${currentWord}"`;
  } else if (currentWord && currentWord !== 'none' && currentWord.length >= 3) {
    statusBarItem.text = `$(list-tree) Impact: 0`;
    statusBarItem.tooltip = `No other matches for "${currentWord}"`;
  } else {
    statusBarItem.text = '$(list-tree) Impact';
    statusBarItem.tooltip = 'Code Impact – click to focus panel';
  }
}

function groupByFile(matches) {
  const byFile = {};
  matches.forEach(m => {
    if (!byFile[m.shortName]) byFile[m.shortName] = [];
    byFile[m.shortName].push(m);
  });
  return byFile;
}

async function findMatches(word, currentUri) {
  const config = vscode.workspace.getConfiguration('codeImpact');
  const maxResults = config.get('maxResults', 20);
  const maxPerFile = config.get('maxPerFile', 5);
  const patterns = config.get('filePatterns', ['**/*.cs']);
  const matches = [];
  const fileCounts = new Map();

  const regex = new RegExp(`\\b${escapeRegExp(word)}\\b`);

  for (const pattern of patterns) {
    if (matches.length >= maxResults) break;
    const files = await vscode.workspace.findFiles(pattern, '**/node_modules/**');
    for (const file of files) {
      if (matches.length >= maxResults) break;
      const shortName = (vscode.workspace.asRelativePath(file).split('/').pop() || '');
      if ((fileCounts.get(shortName) || 0) >= maxPerFile) continue;

      try {
        const doc = await vscode.workspace.openTextDocument(file);
        const isCurrent = currentUri && doc.uri.toString() === currentUri.toString();
        const lines = doc.getText().split('\n');
        for (let i = 0; i < lines.length; i++) {
          if (matches.length >= maxResults) break;
          if ((fileCounts.get(shortName) || 0) >= maxPerFile) break;

          const line = lines[i];
          if (regex.test(line) && !isInCommentOrString(line, line.indexOf(word))) {
            matches.push({
              uri: file,
              shortName,
              line: i + 1,
              preview: line.trim().substring(0, 70),
              isCurrent
            });
            fileCounts.set(shortName, (fileCounts.get(shortName) || 0) + 1);
          }
        }
      } catch (e) {}
    }
  }

  matches.sort((a, b) => {
    if (a.isCurrent && !b.isCurrent) return -1;
    if (!a.isCurrent && b.isCurrent) return 1;
    return a.shortName.localeCompare(b.shortName);
  });

  lastMatchCount = matches.length;
  return matches;
}

function escapeRegExp(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isInCommentOrString(line, index) {
  if (index === -1) return false;
  const before = line.substring(0, index);
  if (before.includes('//')) return true;
  let inString = false;
  let quoteChar = '';
  for (let i = 0; i < before.length; i++) {
    const char = before[i];
    if ((char === '"' || char === "'") && before[i - 1] !== '\\') {
      if (!inString) { inString = true; quoteChar = char; }
      else if (char === quoteChar) inString = false;
    }
  }
  return inString;
}

class ImpactProvider {
  constructor() {
    this._onDidChangeTreeData = new vscode.EventEmitter();
    this.onDidChangeTreeData = this._onDidChangeTreeData.event;
  }
  refresh() { this._onDidChangeTreeData.fire(); }
  getTreeItem(element) { return element; }

  async getChildren(element) {
    if (element) {
      return element.matches.map(m => {
        const item = new vscode.TreeItem(`Line ${m.line}`, vscode.TreeItemCollapsibleState.None);
        item.description = m.preview;
        item.tooltip = m.preview;
        item.iconPath = new vscode.ThemeIcon('symbol-method');
        item.command = {
          command: 'code-impact.openFile',
          title: 'Open',
          arguments: [m.uri, m.line - 1]
        };
        return item;
      });
    }

    if (currentWord === 'none' || currentWord.length < 3) {
      const empty = new vscode.TreeItem('No selection');
      empty.description = 'Place cursor on a function or identifier';
      empty.iconPath = new vscode.ThemeIcon('info');
      return [empty];
    }

    const matches = await findMatches(currentWord, vscode.window.activeTextEditor?.document.uri);

    if (matches.length === 0) {
      const none = new vscode.TreeItem('No other matches found');
      none.description = 'Try selecting a different identifier or check your file patterns setting';
      none.iconPath = new vscode.ThemeIcon('info');
      return [none];
    }

    const byFile = groupByFile(matches);
    const items = [];

    const header = new vscode.TreeItem(`${currentWord} (${matches.length})`);
    header.iconPath = new vscode.ThemeIcon('target');
    items.push(header);

    for (const [file, locs] of Object.entries(byFile)) {
      const isCurrent = locs[0].isCurrent;
      const fileItem = new vscode.TreeItem(
        `${file}${isCurrent ? ' (current)' : ''}`,
        vscode.TreeItemCollapsibleState.Expanded
      );
      fileItem.description = `${locs.length} match${locs.length === 1 ? '' : 'es'}`;
      fileItem.iconPath = new vscode.ThemeIcon(isCurrent ? 'file' : 'file-code');
      fileItem.matches = locs;
      items.push(fileItem);
    }

    return items;
  }
}

function deactivate() {}
module.exports = { activate, deactivate };
