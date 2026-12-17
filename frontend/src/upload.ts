import type { TaskFile } from './types';

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:5000';
const API = `${BASE_URL}/api/files`;
const PIECE = 5 * 1024 * 1024;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const auth = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` });

export async function upload(
  file: File,
  department: string,
  onProgress: (percent: number) => void
): Promise<TaskFile> {
  const res = await fetch(API, {
    method: 'POST',
    headers: { ...auth(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ department, name: file.name, type: file.type, size: file.size }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message ?? 'Upload could not start');

  let signedUrl: string | undefined;

  for (let offset = 0; offset < file.size; offset += PIECE) {
    for (let attempt = 1; ; attempt++) {
      let putRes: Response | null = null;
      try {
        putRes = await fetch(`${API}/${data.id}?offset=${offset}`, {
          method: 'PUT',
          headers: { ...auth(), 'Content-Type': 'application/octet-stream' },
          body: file.slice(offset, offset + PIECE),
        });
      } catch {
        putRes = null;
      }

      if (putRes?.ok) {
        const putData = await putRes.json().catch(() => ({}));
        if (typeof putData.url === 'string') signedUrl = putData.url;
        break;
      }

      // 4xx client/auth errors par retry karne ka fayda nahi
      if (putRes && putRes.status >= 400 && putRes.status < 500 && putRes.status !== 429) {
        const errData = await putRes.json().catch(() => ({}));
        throw new Error(errData.message ?? 'Upload rejected by server');
      }

      if (attempt === 8) throw new Error('Upload failed. Check the internet or server.');
      await wait(attempt * 2000);
    }
    onProgress(Math.round((Math.min(offset + PIECE, file.size) / file.size) * 100));
  }

  return {
    id: data.id as string,
    name: file.name,
    type: file.type,
    size: file.size,
    url: signedUrl,
  };
}