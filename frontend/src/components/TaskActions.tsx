import { useState, type ChangeEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useTasks } from '../TaskContext';
import { upload } from '../upload';
import type { Task, TaskFile } from '../types';

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:5000';

function getFileUrl(url?: string) {
  if (!url) return '';
  return url.startsWith('http') ? url : `${BASE_URL}${url}`;
}

export default function TaskActions({ task }: { task: Task }) {
  const { user } = useAuth();
  const { updateStatus } = useTasks();

  const [uploadedFile, setUploadedFile] = useState<TaskFile | null>(
    task.submissionFile ?? null
  );
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  if (!user) return null;

  const isAssignee = task.assigneeId === user.id;
  const isApprover = task.createdById === user.id;
  const fileHref = getFileUrl(task.submissionFile?.url);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');
    setUploading(true);
    setProgress(0);

    try {
      const saved = await upload(file, task.department, setProgress);
      setUploadedFile(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File upload failed');
      setUploadedFile(null);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = () => {
    if (!uploadedFile) return;
    updateStatus(task.id, 'submitted', undefined, uploadedFile);
  };

  const reject = () => {
    const reason = window.prompt('Reason for rejection')?.trim();
    if (reason) updateStatus(task.id, 'inProgress', reason);
  };

  return (
    <div className="actions">
      {task.feedback && <p className="feedback">Rejected: {task.feedback}</p>}

      {task.submissionFile && fileHref && task.status !== 'inProgress' && (
        <a
          className="uploaded-link"
          href={fileHref}
          target="_blank"
          rel="noreferrer"
        >
          📎 {task.submissionFile.name}
        </a>
      )}

      {isAssignee && task.status === 'assigned' && (
        <button onClick={() => updateStatus(task.id, 'inProgress')}>
          Start
        </button>
      )}

      {isAssignee && task.status === 'inProgress' && (
        <div className="submit-flow">
          <label className={`upload-btn ${uploading ? 'is-uploading' : ''}`}>
            <input
              type="file"
              hidden
              disabled={uploading}
              onChange={handleFileChange}
            />
            {uploading
              ? `Uploading ${progress}%...`
              : uploadedFile
                ? 'Change File'
                : '📎 Upload Work'}
          </label>

          {uploadedFile && !uploading && (
            <div className="uploaded-preview">
              <span>✅ {uploadedFile.name}</span>
              <button
                type="button"
                className="remove-file"
                aria-label="Remove uploaded file"
                onClick={() => setUploadedFile(null)}
              >
                ×
              </button>
            </div>
          )}

          {error && <p className="upload-error">{error}</p>}

          <button
            type="button"
            disabled={!uploadedFile || uploading}
            onClick={handleSubmit}
          >
            Submit
          </button>
        </div>
      )}

      {isApprover && task.status === 'submitted' && (
        <>
          <button onClick={() => updateStatus(task.id, 'completed')}>
            Approve
          </button>
          <button className="danger" onClick={reject}>
            Reject
          </button>
        </>
      )}
    </div>
  );
}