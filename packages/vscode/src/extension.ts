import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import {
  THEMES,
  FEEDBACK_COMPOSER_BASE,
  FEEDBACK_ENDPOINT,
  USAGE_ENDPOINT,
  USAGE_SCHEMA_VERSION,
  detectDocumentKind,
  emptyUsageState,
  feedbackComposerUrl,
  isSupportedFilename,
  localDayKey,
  markUsageReported,
  optOutUsageState,
  parseUsageState,
  recordUsageDay,
  type DocumentKind,
  type FeedbackState,
  type FeedbackThumb,
  type ThemeId,
  type UsageMilestone,
  type UsageState,
  type WebviewMessage,
} from '@doclume/core';

type InitialDoc = {
  markdown: string;
  kind: DocumentKind;
  feedbackState?: FeedbackState;
  usageOptedOut?: boolean;
};

const FEEDBACK_STATE_KEY = 'doclume.feedbackState';
const FEEDBACK_STATES: ReadonlySet<string> = new Set(['up', 'down', 'dismissed']);
const FEEDBACK_THUMBS: ReadonlySet<string> = new Set(['up', 'down']);

const USAGE_STATE_KEY = 'doclume.usageState.v1';

/** Off when the user disabled sharing in Doclume settings or limited VS Code telemetry. */
function usageOptedOutBySettings(): boolean {
  if (vscode.workspace.getConfiguration('doclume').get<boolean>('shareAnonymousUsage') === false) {
    return true;
  }
  const level = vscode.workspace.getConfiguration('telemetry').get<string>('telemetryLevel');
  return level !== undefined && level !== 'all';
}

/** Anonymous usage milestone only. Resolves false on any failure; the milestone stays pending. */
async function postUsageMilestone(milestone: UsageMilestone): Promise<boolean> {
  try {
    const res = await fetch(USAGE_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ v: USAGE_SCHEMA_VERSION, milestone, host: 'vscode' }),
    });
    return res.ok;
  } catch { return false; }
}

/** Anonymous thumb count only. Fire-and-forget from the extension host. */
function recordThumb(thumb: FeedbackThumb): void {
  try {
    void fetch(FEEDBACK_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ v: 1, thumb, host: 'vscode' }),
    }).catch(() => {});
  } catch { /* offline: the click still counts locally */ }
}

/** Serialise data for embedding in a <script> tag (HTML + JS-in-script safe). */
function safeJson(doc: InitialDoc, theme: string): string {
  return JSON.stringify({ ...doc, theme })
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function getNonce(): string {
  let text = '';
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) text += possible.charAt(Math.floor(Math.random() * possible.length));
  return text;
}

const EXPLICIT_THEMES: ThemeId[] = ['library', 'lamplight', 'manual', 'console', 'contrast'];

/** Same language ids as built-in Markdown preview (incl. Grok Build (formerly Cursor) agent / prompt buffers). */
const MARKDOWN_LIKE = /^(markdown|prompt|instructions|chatagent|skill)$/;
/** Language ids registered by Nunjucks / Jinja / Liquid extensions. */
const TEMPLATE_LIKE = /^(nunjucks|jinja|jinja-md|liquid)$/;

function isMarkdownLikeDocument(document: vscode.TextDocument): boolean {
  return MARKDOWN_LIKE.test(document.languageId) || TEMPLATE_LIKE.test(document.languageId) || isSupportedFilename(document.fileName);
}

function documentKind(document: vscode.TextDocument): DocumentKind {
  return TEMPLATE_LIKE.test(document.languageId) ? 'template' : detectDocumentKind(document.fileName);
}

function findBuiltAsset(files: readonly string[], pattern: RegExp): string {
  return files.filter((file) => pattern.test(file)).sort((a, b) => a.localeCompare(b))[0] ?? '';
}

function getBuiltWebviewAssets(assetsDir: vscode.Uri): { jsFile: string; cssFile: string } {
  try {
    const files = fs.readdirSync(assetsDir.fsPath);
    return {
      jsFile: findBuiltAsset(files, /^index-.*\.js$/),
      cssFile: findBuiltAsset(files, /^index-.*\.css$/),
    };
  } catch (e) {
    console.error('Could not read assets directory:', e);
    return { jsFile: '', cssFile: '' };
  }
}

function themeFromWorkbench(): ThemeId {
  const kind = vscode.window.activeColorTheme.kind;
  if (kind === vscode.ColorThemeKind.Dark || kind === vscode.ColorThemeKind.HighContrast) {
    return 'console';
  }
  return 'manual';
}

function resolvePreviewTheme(config: vscode.WorkspaceConfiguration): ThemeId {
  const raw = config.get<string>('theme');
  if (raw === undefined || raw === null || raw === 'auto') {
    return themeFromWorkbench();
  }
  return EXPLICIT_THEMES.includes(raw as ThemeId) ? (raw as ThemeId) : themeFromWorkbench();
}

function buildWebviewHtml(
  webview: vscode.Webview,
  extensionUri: vscode.Uri,
  nonce: string,
  theme: ThemeId,
  baseUri?: string,
  initialDoc?: InitialDoc,
): string {
  const distDir = vscode.Uri.joinPath(extensionUri, 'dist', 'webview');

  // Find the built JS and CSS files
  const assetsDir = vscode.Uri.joinPath(distDir, 'assets');
  const { jsFile, cssFile } = getBuiltWebviewAssets(assetsDir);

  if (!jsFile) {
    return `<!DOCTYPE html>
<html lang="en" data-theme="${theme}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Doclume</title>
  <style>
    body {
      font-family: Inter, system-ui, sans-serif;
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #111827;
      color: #f9fafb;
    }
    .panel {
      max-width: 42rem;
      padding: 2rem;
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 16px;
      background: rgba(17, 24, 39, 0.92);
      box-shadow: 0 18px 60px rgba(0, 0, 0, 0.28);
    }
    h1 {
      margin: 0 0 0.75rem;
      font-size: 1.25rem;
    }
    p {
      margin: 0.5rem 0 0;
      line-height: 1.6;
      color: rgba(249, 250, 251, 0.82);
    }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      background: rgba(255, 255, 255, 0.08);
      padding: 0.15rem 0.35rem;
      border-radius: 6px;
    }
  </style>
</head>
<body>
  <div class="panel">
    <h1>Doclume preview assets not found</h1>
    <p>Rebuild the extension package so <code>dist/webview/assets/*.js</code> exists, then reopen the preview.</p>
  </div>
</body>
</html>`;
  }

  const jsUri = webview.asWebviewUri(vscode.Uri.joinPath(assetsDir, jsFile));
  const cssUri = cssFile ? webview.asWebviewUri(vscode.Uri.joinPath(assetsDir, cssFile)) : '';

  return `<!DOCTYPE html>
<html lang="en" data-theme="${theme}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy" content="
    default-src 'none';
    base-uri ${webview.cspSource};
    object-src 'none';
    frame-src 'none';
    form-action 'none';
    style-src ${webview.cspSource} 'unsafe-inline';
    script-src 'nonce-${nonce}' ${webview.cspSource} 'unsafe-eval';
    font-src ${webview.cspSource} data:;
    worker-src blob:;
    img-src ${webview.cspSource} https: data:;
  ">
  ${cssUri ? `<link rel="stylesheet" href="${cssUri}" />` : ''}
  ${baseUri ? `<base href="${baseUri}">` : ''}
  <title>Doclume</title>
</head>
<body>
  <div id="root"></div>
  ${initialDoc ? `<script nonce="${nonce}">window.__DOCLUME_INIT__=${safeJson(initialDoc, theme)};</script>` : ''}
  <script type="module" nonce="${nonce}" src="${jsUri}"></script>
</body>
</html>`;
}

async function resolveMarkdownDocument(uri?: vscode.Uri): Promise<vscode.TextDocument | undefined> {
  if (uri) {
    try {
      const doc = await vscode.workspace.openTextDocument(uri);
      return isMarkdownLikeDocument(doc) ? doc : undefined;
    } catch {
      return undefined;
    }
  }
  const editor = vscode.window.activeTextEditor;
  if (!editor) return undefined;
  return isMarkdownLikeDocument(editor.document) ? editor.document : undefined;
}

type ThemeSetting = 'auto' | ThemeId;

const THEME_CYCLE_ORDER: ThemeSetting[] = [
  'auto',
  'library',
  'lamplight',
  'manual',
  'console',
  'contrast',
];

function configurationUpdateTarget(): vscode.ConfigurationTarget {
  return vscode.workspace.workspaceFolders?.length
    ? vscode.ConfigurationTarget.Workspace
    : vscode.ConfigurationTarget.Global;
}

async function selectDoclumeTheme(): Promise<void> {
  type Item = vscode.QuickPickItem & { value: ThemeSetting };
  const items: Item[] = [
    {
      label: '$(color-mode) Auto',
      description: 'Manual in light · Console in dark',
      value: 'auto',
    },
    ...THEMES.map(
      (t): Item => ({
        label: t.name,
        description: t.description,
        detail: t.use,
        value: t.id,
      }),
    ),
  ];
  const picked = await vscode.window.showQuickPick<Item>(items, {
    title: 'Doclume theme',
    matchOnDescription: true,
    matchOnDetail: true,
  });
  if (!picked) return;
  await vscode.workspace
    .getConfiguration('doclume')
    .update('theme', picked.value, configurationUpdateTarget());
}

async function cycleDoclumeTheme(): Promise<void> {
  const cfg = vscode.workspace.getConfiguration('doclume');
  const raw = cfg.get<string>('theme');
  const current: ThemeSetting =
    raw !== undefined && raw !== null && THEME_CYCLE_ORDER.includes(raw as ThemeSetting)
      ? (raw as ThemeSetting)
      : 'auto';
  const i = THEME_CYCLE_ORDER.indexOf(current);
  const next = THEME_CYCLE_ORDER[(i + 1) % THEME_CYCLE_ORDER.length];
  await cfg.update('theme', next, configurationUpdateTarget());
}

const PREVIEW_VIEW_TYPE = 'doclumePreview';

/** The preview that had focus most recently (a new preview starts focused). */
let lastPreviewPanel: vscode.WebviewPanel | undefined;

function trackPreviewPanel(panel: vscode.WebviewPanel): void {
  lastPreviewPanel = panel;
  panel.onDidChangeViewState(() => {
    if (panel.active) lastPreviewPanel = panel;
  });
  panel.onDidDispose(() => {
    if (lastPreviewPanel === panel) lastPreviewPanel = undefined;
  });
}

async function findInPreview(): Promise<void> {
  const panel = lastPreviewPanel;
  if (!panel) {
    void vscode.window.showInformationMessage('Open a Doclume preview first, then use Find in Preview.');
    return;
  }
  panel.reveal(undefined, false);
  const msg: WebviewMessage = { type: 'find' };
  await panel.webview.postMessage(msg);
}

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('doclume.giveFeedback', async () => {
      await vscode.env.openExternal(vscode.Uri.parse(FEEDBACK_COMPOSER_BASE));
    }),
    vscode.commands.registerCommand('doclume.find', findInPreview),
    vscode.commands.registerCommand('doclume.selectTheme', selectDoclumeTheme),
    vscode.commands.registerCommand('doclume.cycleTheme', cycleDoclumeTheme),
    vscode.commands.registerCommand('doclume.openPreview', async (uri?: vscode.Uri) => {
      const document = await resolveMarkdownDocument(uri);
      if (!document) return;

      const config = vscode.workspace.getConfiguration('doclume');
      const panel = vscode.window.createWebviewPanel(
        PREVIEW_VIEW_TYPE,
        `Doclume: ${path.basename(document.fileName)}`,
        vscode.ViewColumn.Active,
        {
          enableScripts: true,
          localResourceRoots: [
            vscode.Uri.joinPath(context.extensionUri, 'dist'),
            vscode.Uri.file(path.dirname(document.fileName)),
            ...(vscode.workspace.workspaceFolders?.map(f => f.uri) || [])
          ],
          retainContextWhenHidden: true,
        },
      );

      panel.iconPath = vscode.Uri.joinPath(context.extensionUri, 'images', 'icon.png');
      trackPreviewPanel(panel);

      const nonce = getNonce();
      let theme = resolvePreviewTheme(config);
      const baseUri = panel.webview.asWebviewUri(vscode.Uri.file(path.dirname(document.fileName))).toString() + '/';
      const kind = documentKind(document);
      const sourceUri = document.uri;
      const sourceUriString = sourceUri.toString();
      let sourceDocument = document;
      const rawFeedbackState = context.globalState.get<string>(FEEDBACK_STATE_KEY);
      const feedbackState =
        rawFeedbackState !== undefined && FEEDBACK_STATES.has(rawFeedbackState)
          ? (rawFeedbackState as FeedbackState)
          : undefined;
      const initialDoc: InitialDoc = {
        markdown: document.getText(),
        kind,
        feedbackState,
        usageOptedOut: usageOptedOutBySettings(),
      };
      panel.webview.html = buildWebviewHtml(panel.webview, context.extensionUri, nonce, theme, baseUri, initialDoc);

      const sendUpdateNow = (markdown = sourceDocument.getText()): void => {
        const msg: WebviewMessage = {
          type: 'update',
          markdown,
          kind,
        };
        panel.webview.postMessage(msg);
      };

      let updateTimer: ReturnType<typeof setTimeout> | undefined;
      let webviewReady = false;
      const queueUpdate = (markdown?: string): void => {
        if (updateTimer) clearTimeout(updateTimer);
        updateTimer = setTimeout(() => {
          updateTimer = undefined;
          if (!webviewReady) return;
          sendUpdateNow(markdown);
        }, 120);
      };

      const refreshFromDisk = async (): Promise<void> => {
        if (sourceDocument.isDirty) return;
        try {
          const markdown = Buffer.from(await vscode.workspace.fs.readFile(sourceUri)).toString('utf8');
          if (sourceDocument.isDirty) return;
          queueUpdate(markdown);
        } catch {
          return;
        }
      };

      const sendTheme = (id: ThemeId): void => {
        const msg: WebviewMessage = { type: 'theme', id };
        panel.webview.postMessage(msg);
      };

      let feedbackShownPending = false;
      let feedbackSettled = feedbackState !== undefined;

      // Repeat-usage state lives here; the webview only reports qualifying days.
      let usageState = parseUsageState(context.globalState.get(USAGE_STATE_KEY));
      const persistUsage = (next: UsageState): ReturnType<typeof context.globalState.update> => {
        usageState = next;
        return context.globalState.update(USAGE_STATE_KEY, next);
      };
      let flushInFlight: Promise<void> | null = null;
      // Concurrent calls share one run. Stored state is re-read before and
      // after every send so this panel never overwrites a newer count or a
      // milestone another panel already reported.
      const flushUsage = (): Promise<void> => {
        if (flushInFlight) return flushInFlight;
        const run = (async (): Promise<void> => {
          const snapshot = parseUsageState(context.globalState.get(USAGE_STATE_KEY)).pending;
          for (const milestone of snapshot) {
            if (usageOptedOutBySettings()) return;
            const stored = parseUsageState(context.globalState.get(USAGE_STATE_KEY));
            if (stored.optedOut) {
              await persistUsage(stored);
              return;
            }
            if (!stored.pending.includes(milestone)) continue;
            if (!(await postUsageMilestone(milestone))) return;
            if (usageOptedOutBySettings()) return;
            const latest = parseUsageState(context.globalState.get(USAGE_STATE_KEY));
            if (latest.optedOut) {
              await persistUsage(latest);
              return;
            }
            await persistUsage(markUsageReported(latest, milestone));
          }
        })();
        flushInFlight = run;
        void run.finally(() => {
          if (flushInFlight === run) flushInFlight = null;
        });
        return run;
      };
      const recordQualifyingDay = (): void => {
        if (usageOptedOutBySettings()) {
          persistUsage(optOutUsageState(usageState));
          return;
        }
        // Re-read: another panel may have counted today first. A stored opt-out
        // from when settings were off resets to fresh now that sharing is on,
        // keeping reported milestones so they are not sent again.
        const stored = parseUsageState(context.globalState.get(USAGE_STATE_KEY));
        const base = stored.optedOut ? { ...emptyUsageState(), reported: stored.reported } : stored;
        const { state: next } = recordUsageDay(base, localDayKey());
        if (next !== base) persistUsage(next);
        void flushUsage();
      };
      if (!usageOptedOutBySettings() && usageState.pending.length > 0) void flushUsage();

      // Send initial content once webview signals ready
      panel.webview.onDidReceiveMessage((msg) => {
        if (msg.type === 'ready') {
          webviewReady = true;
          sendTheme(theme);
          sendUpdateNow();
        } else if (msg.type === 'feedback-shown') {
          feedbackShownPending = true;
        } else if (msg.type === 'feedback-settled' && FEEDBACK_STATES.has(msg.state)) {
          // Another panel may have settled already; never overwrite or double-record.
          const alreadySettled =
            feedbackSettled || context.globalState.get(FEEDBACK_STATE_KEY) !== undefined;
          feedbackSettled = true;
          feedbackShownPending = false;
          if (!alreadySettled) {
            void context.globalState.update(FEEDBACK_STATE_KEY, msg.state);
            if (FEEDBACK_THUMBS.has(msg.state)) recordThumb(msg.state as FeedbackThumb);
          }
        } else if (msg.type === 'feedback-open' && FEEDBACK_THUMBS.has(msg.thumb)) {
          void vscode.env.openExternal(vscode.Uri.parse(feedbackComposerUrl(msg.thumb, 'vscode')));
        } else if (msg.type === 'usage-qualifying') {
          recordQualifyingDay();
        }
      });

      // Watch for document changes
      const docListener = vscode.workspace.onDidChangeTextDocument((e) => {
        if (e.document.uri.toString() !== sourceUriString) return;
        sourceDocument = e.document;
        queueUpdate();
      });

      // Text document events do not cover every external filesystem write.
      const onFileChange = (): void => {
        void refreshFromDisk();
      };
      const fileWatcher = sourceUri.scheme === 'file'
        ? vscode.workspace.createFileSystemWatcher(
            new vscode.RelativePattern(vscode.Uri.file(path.dirname(sourceUri.fsPath)), path.basename(sourceUri.fsPath)),
          )
        : undefined;
      const fileChangeListener = fileWatcher?.onDidChange(onFileChange);
      const fileCreateListener = fileWatcher?.onDidCreate(onFileChange);
      const fileDeleteListener = fileWatcher?.onDidDelete(onFileChange);

      // Watch for config changes
      const configListener = vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration('doclume.theme')) {
          theme = resolvePreviewTheme(vscode.workspace.getConfiguration('doclume'));
          sendTheme(theme);
        }
        if (
          e.affectsConfiguration('doclume.shareAnonymousUsage') ||
          e.affectsConfiguration('telemetry.telemetryLevel')
        ) {
          const optedOut = usageOptedOutBySettings();
          if (optedOut) persistUsage(optOutUsageState(usageState));
          const msg: WebviewMessage = { type: 'usage-setting', optedOut };
          void panel.webview.postMessage(msg);
        }
      });

      const colorThemeListener = vscode.window.onDidChangeActiveColorTheme(() => {
        const cfg = vscode.workspace.getConfiguration('doclume');
        const raw = cfg.get<string>('theme');
        if (raw === undefined || raw === null || raw === 'auto') {
          theme = themeFromWorkbench();
          sendTheme(theme);
        }
      });

      panel.onDidDispose(() => {
        if (
          feedbackShownPending && !feedbackSettled &&
          context.globalState.get(FEEDBACK_STATE_KEY) === undefined
        ) {
          void context.globalState.update(FEEDBACK_STATE_KEY, 'dismissed');
        }
        if (updateTimer) clearTimeout(updateTimer);
        docListener.dispose();
        fileChangeListener?.dispose();
        fileCreateListener?.dispose();
        fileDeleteListener?.dispose();
        fileWatcher?.dispose();
        configListener.dispose();
        colorThemeListener.dispose();
      });
    }),
  );
}

export function deactivate(): void {}
