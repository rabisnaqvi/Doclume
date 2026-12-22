import type { Ref } from 'react';
import { Icon } from './Icon.js';

interface PrivacyDialogProps {
  optedOut: boolean;
  doNotTrack: boolean;
  onUsageToggle: (optedOut: boolean) => void;
  ref?: Ref<HTMLDialogElement>;
}

/**
 * Shared privacy disclosure for the landing page and reader footer.
 * The usage toggle is the web opt-out: off means no counting, no sending.
 */
export function PrivacyDialog({ optedOut, doNotTrack, onUsageToggle, ref }: PrivacyDialogProps) {
  return (
    <dialog ref={ref} className="privacy-dialog" aria-labelledby="privacy-title">
      <button
        aria-label="Close"
        onClick={(event) => event.currentTarget.closest('dialog')?.close()}
      >
        <Icon name="close" />
      </button>
      <h3 id="privacy-title">Privacy</h3>
      <p>
        Doclume opens documents in your browser. It saves your last document and reading preferences on this
        device when browser storage is available.
      </p>
      <p>
        Use Close document in the reader to remove the saved copy. Remote images in a document may contact
        their original hosts.
      </p>
      <p>
        If you answer the one-time “Enjoying Doclume?” prompt, Doclume counts that single click
        anonymously to improve the reader. Nothing about your document is sent with it.
      </p>
      <p>
        Doclume also counts distinct days you read a real document in this browser, and sends one
        anonymous count when the total reaches 1, 2, 5 or 10 days. Only that milestone number,
        “web”, and a schema version are sent — no identifiers, document information
        or reading history. The hosting provider sees the request itself (such as its time and
        network address) only to answer it. Days read while this is off are not counted.
      </p>
      <label className="privacy-dialog__toggle">
        <input
          type="checkbox"
          checked={!optedOut}
          disabled={doNotTrack}
          onChange={(event) => onUsageToggle(!event.target.checked)}
        />
        Share anonymous usage counts
      </label>
      {doNotTrack && (
        <p className="privacy-dialog__note">Your browser’s Do Not Track setting keeps this off.</p>
      )}
    </dialog>
  );
}
