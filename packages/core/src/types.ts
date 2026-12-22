export type ThemeId = 'library' | 'lamplight' | 'manual' | 'console' | 'contrast';

export interface Theme {
  id: ThemeId;
  name: string;
  description: string;
  use: string;
  swatchBg: string;
  swatchFg: string;
  swatchAccent: string;
  fontPreview: string;
  letter: string;
  mermaidTheme: 'dark' | 'neutral';
  isDark: boolean;
}

/** `template`: Jinja-family tags (Nunjucks, Jinja, Liquid) render as styled tokens. */
export type DocumentKind = 'markdown' | 'template';

export interface RenderOptions {
  kind?: DocumentKind;
}

export interface TocEntry {
  id: string;
  level: number;
  text: string;
}

export interface DocState {
  markdown: string;
  name: string;
}

export interface ReadingStats {
  words: number;
  minutes: number;
}

export interface DocumentRenderResult {
  html: string;
  toc: TocEntry[];
  stats: ReadingStats;
}

export interface Prefs {
  theme: ThemeId;
  sidebarCollapsed: boolean;
}

export type FeedbackHost = 'web' | 'vscode';
export type FeedbackThumb = 'up' | 'down';
/** Settled feedback-prompt state, persisted per host. Absent means unseen. */
export type FeedbackState = FeedbackThumb | 'dismissed';

export type UsageMilestone = 1 | 2 | 5 | 10;

/**
 * Local repeat-usage state, persisted per host (web localStorage, VSCode
 * globalState). Only the latest qualifying day is kept, never day history.
 * `pending` milestones are unsent; `reported` were accepted by the server.
 */
export interface UsageState {
  count: number;
  lastDay: string | null;
  pending: UsageMilestone[];
  reported: UsageMilestone[];
  optedOut: boolean;
}

export type WebviewMessage =
  | { type: 'update'; markdown: string; kind: DocumentKind }
  | { type: 'theme'; id: ThemeId }
  | { type: 'find' }
  | { type: 'usage-setting'; optedOut: boolean };

export type HostMessage =
  | { type: 'ready' }
  | { type: 'feedback-shown' }
  | { type: 'feedback-settled'; state: FeedbackState }
  | { type: 'feedback-open'; thumb: FeedbackThumb }
  | { type: 'usage-qualifying' };
