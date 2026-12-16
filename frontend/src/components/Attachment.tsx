import type { Message } from '../types';

const SERVER = 'http://localhost:5000';

function readable(bytes: number) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${Math.ceil(bytes / 1024)} KB`;
}

export default function Attachment({ file }: { file: NonNullable<Message['file']> }) {
  const url = SERVER + file.url;
  const isImage = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type);
  const isVideo = ['video/mp4', 'video/webm', 'video/quicktime'].includes(file.type);

  return (
    <div className="attachment">
      {isImage && (
        <a href={url} target="_blank" rel="noreferrer">
          <img src={url} alt={file.name} />
        </a>
      )}
      {isVideo && <video src={url} controls preload="metadata" />}
      <a href={`${url}&download=1`}>
        ⬇ {file.name} ({readable(file.size)})
      </a>
    </div>
  );
}