import { useEffect, useState, type ChangeEvent } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  CheckSquare,
  PlusCircle,
  MessageSquare,
  Users,
  Circle,
  LogOut,
  Check,
  Camera,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { menu } from '../permissions';
import UrgentBar from './UrgentBar';
import '../styles/styles-with-sidebar.css';

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:5000';

const icons: Record<string, typeof Circle> = {
  Dashboard: LayoutDashboard,
  Tasks: CheckSquare,
  'Create Task': PlusCircle,
  Chat: MessageSquare,
  Organization: Users,
};

function compressImage(file: File, maxSize = 512): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Image processing failed'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function Layout() {
  const { user, logout, updateAvatar } = useAuth();
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  // Esc key se photo modal band ho
  useEffect(() => {
    if (!previewOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewOpen]);

  if (!user) return null;

  const initial = user.name?.trim().charAt(0).toUpperCase() || 'U';

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      window.alert('Please select an image file (JPG, PNG, WEBP, GIF).');
      return;
    }

    setUploadingAvatar(true);
    try {
      const dataUrl = await compressImage(file, 512);
      const res = await fetch(`${BASE_URL}/api/users/me/avatar`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({ avatar: dataUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message ?? 'Could not upload photo');
      updateAvatar(data.avatar);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Photo upload failed');
    } finally {
      setUploadingAvatar(false);
    }
  };

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-logo">
            <Check />
          </span>
          <span className="brand-text">
            TASK<b>FLOW</b>
          </span>
        </div>

        <nav className="side-nav">
          {menu
            .filter((item) => !item.roles || item.roles.includes(user.role))
            .map((item) => {
              const Icon = icons[item.label] ?? Circle;
              return (
                <NavLink key={item.path} to={item.path} end className="side-link">
                  <Icon className="icon" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
        </nav>

        <div className="side-profile">
          <div className={`avatar-upload ${uploadingAvatar ? 'is-loading' : ''}`}>
            {user.avatar ? (
              <button
                type="button"
                className="avatar-open-btn"
                title="Click to view photo"
                onClick={() => setPreviewOpen(true)}
              >
                <img className="avatar" src={user.avatar} alt={user.name} />
              </button>
            ) : (
              <label
                className="avatar-open-btn"
                title="Click to upload profile photo"
              >
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  disabled={uploadingAvatar}
                  onChange={handleAvatarChange}
                />
                <span className="avatar avatar-fallback">{initial}</span>
              </label>
            )}

            <label
              className="avatar-badge"
              title="Upload / Change profile photo"
            >
              <input
                type="file"
                accept="image/*"
                hidden
                disabled={uploadingAvatar}
                onChange={handleAvatarChange}
              />
              <Camera size={12} />
            </label>
          </div>

          <div className="who">
            <strong>{user.name}</strong>
            <span>({user.role})</span>
          </div>
        </div>

        <button className="logout-btn" onClick={logout}>
          <LogOut className="icon" />
          Log out
        </button>

        <div className="side-footer">Build • Manage • Grow</div>
      </aside>

      <main>
        <UrgentBar />
        <Outlet />
      </main>

      {/* Profile Photo Lightbox Modal */}
      {previewOpen && user.avatar && (
        <div
          className="avatar-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`${user.name} profile photo`}
          onClick={() => setPreviewOpen(false)}
        >
          <div
            className="avatar-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="avatar-modal-close"
              aria-label="Close photo preview"
              onClick={() => setPreviewOpen(false)}
            >
              <X size={18} />
            </button>

            <img
              className="avatar-modal-img"
              src={user.avatar}
              alt={user.name}
            />

            <div className="avatar-modal-meta">
              <strong>{user.name}</strong>
              <span>({user.role})</span>
            </div>

            <label className={`avatar-modal-change ${uploadingAvatar ? 'is-loading' : ''}`}>
              <input
                type="file"
                accept="image/*"
                hidden
                disabled={uploadingAvatar}
                onChange={handleAvatarChange}
              />
              <Camera size={15} />
              <span>{uploadingAvatar ? 'Uploading...' : 'Change Photo'}</span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
}