// The installed app (Tauri, desktop/) runs this same page. A few things a plain
// webview can't do get a native path here; in a browser everything stays web.

type Tauri = { core: { invoke: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T> } };
const tauri = (): Tauri | null => (globalThis as any).__TAURI__ ?? null;

/** True inside the installed app (Windows, macOS, Linux, Android). */
export const isApp = () => !!tauri();
/** True on a phone or tablet (Android app, or a phone browser). */
export const isPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

/**
 * Saves a text file. In a browser it downloads. In the app on a computer it opens
 * the system's Save dialog. In the Android app, where neither works, it copies the
 * text to the clipboard. Returns what happened, to tell the person.
 */
export async function saveText(name: string, text: string): Promise<string> {
  const t = tauri();
  if (t && !isPhone()) {
    const path = await t.core.invoke<string | null>('save_file', { name, text });
    return path ? `Saved to ${path}.` : 'Not saved.';
  }
  if (t) {
    await navigator.clipboard.writeText(text);
    return 'Copied the backup to the clipboard. Paste it into a note or a file to keep it.';
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return `Saved ${name}.`;
}
