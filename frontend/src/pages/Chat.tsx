import { useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import Attachment from '../components/Attachment';
import Composer from '../components/Composer';
import { useChat } from '../ChatContext';
import { users } from '../data';
import { canCreateTask } from '../permissions';
import '../styles/Chat.css';

const allDepartments = ['All', 'Marketing', 'Creative', 'Warehouse', 'Logistics', 'Technical', 'Support'];

export default function Chat() {
  const { user } = useAuth();
  const { messages, sendMessage } = useChat();
  const navigate = useNavigate();

  // Director ko saare departments, aur baaki sabhi ko 'All' + unke assigned departments
  const departments =
    user?.role === 'director'
      ? allDepartments
      : Array.from(new Set(['All', ...(user?.departments ?? [])]));

  const [department, setDepartment] = useState(departments[0] ?? 'All');
  const roomMessages = messages.filter((m) => m.department === department);
  const lastId = roomMessages.at(-1)?.id;

  const boxRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (box && stickToBottom.current) box.scrollTop = box.scrollHeight;
  }, [department, lastId]);

  if (!user) return null;

  // Photos and videos change the height after loading
  const keepAtBottom = () => {
    const box = boxRef.current;
    if (box && stickToBottom.current) box.scrollTop = box.scrollHeight;
  };

  const nameOf = (id: string) => users.find((u) => u.id === id)?.name ?? 'Unknown';

  return (
    <div className="chat-page">
      {/* Main Frosted Ivory & Gold Chat Card */}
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
            }}
          >
            {roomMessages.length === 0 && <p className="empty">No messages yet</p>}
            {roomMessages.map((m) => (
              <div key={m.id} className={m.senderId === user.id ? 'message mine' : 'message'}>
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

      {/* Right spacer so Zarkan Jewellery logo & gems in Chat.jpg stay visible */}
      <div className="brand-showcase" aria-hidden="true" />
    </div>
  );
}