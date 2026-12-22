// packages/core/src/index.ts

export { renderDocument } from './renderer.js';
export { destroyMediaViewer } from './media-viewer.js';

export { bootstrapRoot } from './bootstrap.js';
export {
  FEEDBACK_COMPOSER_BASE,
  FEEDBACK_ENDPOINT,
  FEEDBACK_ENDPOINT_WEB,
  feedbackComposerUrl,
} from './feedback.js';
export {
  USAGE_ENDPOINT,
  USAGE_ENDPOINT_WEB,
  USAGE_SCHEMA_VERSION,
  emptyUsageState,
  localDayKey,
  markUsageReported,
  optOutUsageState,
  parseUsageState,
  recordUsageDay,
} from './usage.js';
export { THEMES } from './themes.js';
export { detectDocumentKind, isSupportedFilename, SUPPORTED_EXTENSIONS } from './document-kind.js';
export type {
  ThemeId,
  Theme,
  TocEntry,
  DocumentKind,
  RenderOptions,
  DocState,
  DocumentRenderResult,
  Prefs,
  WebviewMessage,
  HostMessage,
  FeedbackHost,
  FeedbackThumb,
  FeedbackState,
  UsageMilestone,
  UsageState,
} from './types.js';
