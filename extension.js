const vscode = require('vscode');

let currentWord = 'none';
let treeDataProvider;
let statusBarItem;

function activate(context) {
  // First-use welcome
  const hasSeenWelcome = context.globalState.get('codeImpact.hasSeenWelcome', false);
  if (!hasSeenWelcome) {
    vscode.window.showInformationMessage(
      'Code Impact is ready! Place your cursor on a function to see where it is used. Open the Impact panel or hover for details.',
      'Got it',
      'Open Impact Panel'
    ).then(selection => {
      if (selection === 'Open Impact Panel') {
        vscode.commands.executeCommand('impactView.focus');
      }
    });
    context.globalState.update('codeImpact.hasSeenWelcome', true);
  }

  // Status bar item for persistent access
  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.text = '$(list-tree) Impact';
  statusBarItem.tooltip = 'Code Impact – click to focus panel';
  statusBarItem.command = 'impactView.focus';
  statusBarItem.show();
  context.subscriptions.push(statusBarItem);

  treeDataProvider = new ImpactProvider();
  vscode.window.registerTreeDataProvider('impactView', treeDataProvider);

  // Improved hover with richer context
  const hoverProvider = vscode.languages.registerHoverProvider(
    { pattern: '**/*.cs' },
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
        const byFile = {};
        matches.forEach(m => {
          if (!byFile[m.shortName]) byFile[m.shortName] = [];
          byFile[m.shortName].push(m);
        });
        for (const [file, locs] of Object.entries(byFile)) {
          md.appendMarkdown(`**${file}**\n`);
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
  if (currentWord && currentWord !== 'none' && currentWord.length >= 3) {
    statusBarItem.text = `$(list-tree) Impact: ${currentWord}`;
  } else {
    statusBarItem.text = '$(list-tree) Impact';
  }
}

async function findMatches(word, currentUri) {
  const config = vscode.workspace.getConfiguration('codeImpact');
  const maxResults = config.get('maxResults', 12);
  const matches = [];
  const files = await vscode.workspace.findFiles('**/*.cs', '**/node_modules/**');

  // Improved matching: word boundary
  const regex = new RegExp(`\\b${escapeRegExp(word)}\\b`);

  for (const file of files) {
    if (matches.length >= maxResults) break;
    try {
      const doc = await vscode.workspace.openTextDocument(file);
      if (currentUri && doc.uri.toString() === currentUri.toString()) continue;
      const lines = doc.getText().split('\n');
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (regex.test(line) && !isInCommentOrString(line, line.indexOf(word))) {
          const relative = vscode.workspace.asRelativePath(file);
          const shortName = relative.split('/').pop() || relative;
          matches.push({
            uri: file,
            shortName,
            line: i + 1,
            preview: line.trim().substring(0, 70)
          });
          if (matches.length >= maxResults) break;
        }
      }
    } catch (e) {}
  }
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

  async getChildren() {
    if (currentWord === 'none' || currentWord.length < 3) {
      const empty = new vscode.TreeItem('No selection');
      empty.description = 'Place cursor on a function or right-click → Show Impact';
      empty.iconPath = new vscode.ThemeIcon('info');
      return [empty];
    }

    const header = new vscode.TreeItem(`SELECTED: ${currentWord.toUpperCase()}`);
    header.iconPath = new vscode.ThemeIcon('target');

    const matches = await findMatches(currentWord, vscode.window.activeTextEditor?.document.uri);

    if (matches.length === 0) {
      const none = new vscode.TreeItem('No other matches found');
      none.iconPath = new vscode.ThemeIcon('info');
      return [header, none];
    }

    const countItem = new vscode.TreeItem(`${matches.length} location${matches.length === 1 ? '' : 's'}`);
    countItem.iconPath = new vscode.ThemeIcon('list-flat');

    const items = matches.map(m => {
      const item = new vscode.TreeItem(`${m.shortName} : ${m.line}`);
      item.description = m.preview;
      item.tooltip = m.preview;
      item.iconPath = new vscode.ThemeIcon('file-code');
      item.command = {
        command: 'code-impact.openFile',
        title: 'Open',
        arguments: [m.uri, m.line - 1]
      };
      return item;
    });

    return [header, countItem, ...items];
  }
}

function deactivate() {}
module.exports = { activate, deactivate };
