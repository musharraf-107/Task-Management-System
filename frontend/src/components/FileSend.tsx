import { useState } from 'react';

const API = 'http://localhost:5000/api/files';
const PIECE = 5 * 1024 * 1024;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const auth = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

async function upload(file: File, department: string, onProgress: (percent: number) => void) {
  const res = await fetch(API, {
    method: 'POST',
    headers: { ...auth(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ department, name: file.name, type: file.type, size: file.size }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message ?? 'Upload could not start');

  for (let offset = 0; offset < file.size; offset += PIECE) {
    // Retry a failed piece instead of restarting the whole file
    for (let attempt = 1; ; attempt++) {
      const ok = await fetch(`${API}/${data.id}?offset=${offset}`, {
        method: 'PUT',
        headers: { ...auth(), 'Content-Type': 'application/octet-stream' },
        body: file.slice(offset, offset + PIECE),
      })
        .then((r) => r.ok)
        .catch(() => false);

      if (ok) break;
      if (attempt === 8) throw new Error('Upload failed. Check the internet or server.');
      await wait(attempt * 2000);
    }
    onProgress(Math.round((Math.min(offset + PIECE, file.size) / file.size) * 100));
  }
}

export default function FileSend({ department }: { department: string }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async (file: File) => {
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    setBusy(true);
    setStatus(`${file.name}: 0%`);
    try {
      await upload(file, department, (p) => setStatus(`${file.name} (${department}): ${p}%`));
      setStatus('');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Upload failed');
    } finally {
      window.removeEventListener('beforeunload', warn);
      setBusy(false);
    }
  };

  return (
    <div className="file-send">
      <label className={busy ? 'attach disabled' : 'attach'}>
        📎 Photo / Video / File
        <input
          type="file"
          hidden
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) send(file);
          }}
        />
      </label>
      {status && <span role="status">{status}</span>}
    </div>
  );
}