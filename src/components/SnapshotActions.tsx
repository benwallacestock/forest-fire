import { useState } from "react";
import * as htmlToImage from "html-to-image";
import { Icon } from "./ui";

interface Props {
  /** The element to snapshot — typically the `#snapshot-area` div. */
  targetSelector?: string;
  /** Filename (without extension) for downloads. */
  filename: string;
}

async function snapshotBlob(selector: string) {
  const node = document.querySelector(selector) as HTMLElement | null;
  if (!node) throw new Error(`No element matching "${selector}"`);
  return await htmlToImage.toBlob(node, {
    pixelRatio: 2,
    cacheBust: true,
    backgroundColor: null,
  });
}

type Status = { text: string; tone: "muted" | "ok" | "error" } | null;

export function SnapshotActions({
  targetSelector = "#snapshot-area",
  filename,
}: Props) {
  const [status, setStatus] = useState<Status>(null);
  const [busy, setBusy] = useState(false);

  function done(text: string) {
    setStatus({ text, tone: "ok" });
    window.setTimeout(() => setStatus(null), 2500);
  }

  async function copyImage() {
    setBusy(true); setStatus({ text: "Rendering…", tone: "muted" });
    try {
      const blob = await snapshotBlob(targetSelector);
      if (!blob) throw new Error("Empty render");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      done("Copied — paste it into Slack");
    } catch (e) {
      console.error(e);
      setStatus({ text: "Couldn't copy — try Download instead.", tone: "error" });
    } finally { setBusy(false); }
  }

  async function downloadImage() {
    setBusy(true); setStatus({ text: "Rendering…", tone: "muted" });
    try {
      const blob = await snapshotBlob(targetSelector);
      if (!blob) throw new Error("Empty render");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${filename}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      done("Downloaded");
    } catch (e) {
      console.error(e);
      setStatus({ text: "Couldn't render image — see console.", tone: "error" });
    } finally { setBusy(false); }
  }

  return (
    <div className="btn-row">
      {status && (
        <span
          role="status"
          className={`save-state ${status.tone === "ok" ? "flash" : ""}`}
          style={status.tone === "error" ? { color: "var(--red)" } : undefined}
        >
          {status.tone === "ok" && <Icon name="check" size={14} />}
          {status.text}
        </span>
      )}
      <button className="btn secondary sm" onClick={downloadImage} disabled={busy}>
        <Icon name="download" /> Download PNG
      </button>
      <button className="btn sm" onClick={copyImage} disabled={busy}>
        <Icon name="copy" /> Copy as image
      </button>
    </div>
  );
}
