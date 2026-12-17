import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import Attachment from '../components/Attachment';
import Composer from '../components/Composer';
import { useChat } from '../ChatContext';
import { users } from '../data';
import { canCreateTask } from '../permissions';
import type { Message } from '../types';
import '../styles/Chat.css';

const allDepartments = ['All', 'Marketing', 'Creative', 'Warehouse', 'Logistics', 'Technical', 'Support'];

interface ContextMenuState {
  message: Message;
  x: number;
  y: number;
}

export default function Chat() {
  const { user } = useAuth();
  const { messages, sendMessage, deleteMessage } = useChat();
  const navigate = useNavigate();

  const departments =
    user?.role === 'director'
      ? allDepartments
      : Array.from(new Set(['All', ...(user?.departments ?? [])]));

  const [department, setDepartment] = useState(departments[0] ?? 'All');
  const [menu, setMenu] = useState<ContextMenuState | null>(null);

  const roomMessages = messages.filter((m) => m.department === department);
  const lastId = roomMessages.at(-1)?.id;

  const boxRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (box && stickToBottom.current) box.scrollTop = box.scrollHeight;
  }, [department, lastId]);

  // Bahar click ya Escape se right-click menu band ho
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(null);
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', close);
    };
  }, [menu]);

  if (!user) return null;

  const keepAtBottom = () => {
    const box = boxRef.current;
    if (box && stickToBottom.current) box.scrollTop = box.scrollHeight;
  };

  const nameOf = (id: string) => users.find((u) => u.id === id)?.name ?? 'Unknown';

  const openMenu = (e: MouseEvent<HTMLDivElement>, m: Message) => {
    e.preventDefault();
    e.stopPropagation();

    const menuWidth = 190;
    const menuHeight = 140;
    const x = Math.min(e.clientX, window.innerWidth - menuWidth - 10);
    const y = Math.min(e.clientY, window.innerHeight - menuHeight - 10);

    setMenu({ message: m, x: Math.max(8, x), y: Math.max(8, y) });
  };

  const handleCopy = () => {
    if (!menu) return;
    navigator.clipboard?.writeText(menu.message.text).catch(() => {});
    setMenu(null);
  };

  const handleDelete = async () => {
    if (!menu) return;
    const target = menu.message;
    setMenu(null);
    if (!window.confirm('Delete this message?')) return;
    await deleteMessage(target.id);
  };

  const handleCreateTask = () => {
    if (!menu) return;
    const m = menu.message;
    setMenu(null);
    navigate('/create', {
      state: { title: m.text, department: m.department, messageId: m.id },
    });
  };

  const canDeleteMessage = (m: Message) =>
    m.senderId === user.id || user.role === 'director';

  return (
    <div className="chat-page">
      <div className="chat-card">
        <div className="chat-header">
          <h1>Chat</h1>
        </div>

        <div className="chat">
          <div className="rooms">
            {departments.map((d) => (
              <button
                key={d}
                className={d === department ? 'room active' : 'room'}
                onClick={() => {
                  stickToBottom.current = true;
                  setMenu(null);
                  setDepartment(d);
                }}
              >
                {d}
              </button>
            ))}
          </div>

          <div
            className="messages"
            ref={boxRef}
            onLoadCapture={keepAtBottom}
            onLoadedMetadataCapture={keepAtBottom}
            onScroll={(e) => {
              const box = e.currentTarget;
              stickToBottom.current = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
              if (menu) setMenu(null);
            }}
          >
            {roomMessages.length === 0 && <p className="empty">No messages yet</p>}
            {roomMessages.map((m) => (
              <div
                key={m.id}
                className={m.senderId === user.id ? 'message mine' : 'message'}
                onContextMenu={(e) => openMenu(e, m)}
              >
                <strong>{nameOf(m.senderId)}</strong>
                {m.file ? <Attachment file={m.file} /> : <p>{m.text}</p>}
                <small>{new Date(m.at).toLocaleString()}</small>
                {m.convertedToTask && <p className="converted">✓ Task has been completed</p>}
                {!m.convertedToTask && m.senderId !== user.id && canCreateTask(user.role) && (
                  <button
                    onClick={() =>
                      navigate('/create', {
                        state: { title: m.text, department: m.department, messageId: m.id },
                      })
                    }
                  >
                    Create Task
                  </button>
                )}
              </div>
            ))}
          </div>

          <Composer
            key={department}
            department={department}
            onSend={() => {
              stickToBottom.current = true;
            }}
            onSendText={(text) => sendMessage(department, user.id, text)}
          />
        </div>
      </div>

      <div className="brand-showcase" aria-hidden="true" />

      {/* WhatsApp-style Right-Click Context Menu */}
      {menu && (
        <div
          className="chat-context-menu"
          style={{ top: menu.y, left: menu.x }}
          role="menu"
          onClick={(e) => e.stopPropagation()}
        >
          {!menu.message.file && (
            <button type="button" role="menuitem" onClick={handleCopy}>
              Copy Text
            </button>
          )}

          {!menu.message.convertedToTask &&
            menu.message.senderId !== user.id &&
            canCreateTask(user.role) && (
              <button type="button" role="menuitem" onClick={handleCreateTask}>
                Create Task
              </button>
            )}

          {canDeleteMessage(menu.message) && (
            <button
              type="button"
              role="menuitem"
              className="menu-delete"
              onClick={handleDelete}
            >
              🗑 Delete Message
            </button>
          )}
        </div>
      )}
    </div>
  );
}