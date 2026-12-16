import { useState } from 'react';
import { upload } from '../upload';

const emojis = ['😀', '😂', '😊', '😍', '👍', '🙏', '👏', '🎉', '🔥', '✅', '❤️', '😢'];

interface Props {
  department: string;
  onSend: () => void;
  onSendText: (text: string) => void;
}

export default function Composer({ department, onSend, onSendText }: Props) {
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [showEmojis, setShowEmojis] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const busy = progress !== null;

  // Send button ya Enter dabane par hi kuch jata hai
  const send = async () => {
    const message = text.trim();
    if (busy || (!file && !message)) return;
    setError('');
    setShowEmojis(false);
    onSend();

    if (file) {
      const warn = (e: BeforeUnloadEvent) => e.preventDefault();
      window.addEventListener('beforeunload', warn);
      setProgress(0);
      try {
        await upload(file, department, setProgress);
        setFile(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Upload failed');
        return;
      } finally {
        window.removeEventListener('beforeunload', warn);
        setProgress(null);
      }
    }

    if (message) onSendText(message);
    setText('');
  };

  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      {file && (
        <div className="selected">
          <span>
            📄 {file.name} {busy && `- ${progress}%`}
          </span>
          {!busy && (
            <button type="button" aria-label="Remove file" onClick={() => setFile(null)}>
              ✕
            </button>
          )}
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}

      <textarea
        rows={1}
        value={text}
        disabled={busy}
        maxLength={1000}
        placeholder="Type a message"
        aria-label="Message"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            send();
          }
        }}
      />

      {showEmojis && (
        <div className="emojis">
          {emojis.map((emoji) => (
            <button key={emoji} type="button" onClick={() => setText((old) => old + emoji)}>
              {emoji}
            </button>
          ))}
        </div>
      )}

      <div className="tools">
        <label className="tool" title="Attach file">
          📎
          <input
            type="file"
            hidden
            disabled={busy}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setError('');
              e.target.value = '';
            }}
          />
        </label>
        <button type="button" className="tool" aria-label="Emoji" disabled={busy} onClick={() => setShowEmojis(!showEmojis)}>
          🙂
        </button>
        <button type="submit" className="send-button" disabled={busy || (!file && !text.trim())}>
          Send ➤
        </button>
      </div>
    </form>
  );
}
