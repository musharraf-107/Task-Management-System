import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useTasks } from '../TaskContext';

const supported = 'Notification' in window;

export default function UrgentBar() {
  const { user } = useAuth();
  const { tasks } = useTasks();
  const [permission, setPermission] = useState(supported ? Notification.permission : 'denied');

  const urgent = tasks.filter(
    (t) =>
      t.urgent &&
      t.assigneeId === user?.id &&
      (t.status === 'assigned' || t.status === 'inProgress'),
  );

  // Har naye urgent task par ek baar notification
  useEffect(() => {
    if (permission !== 'granted') return;
    for (const task of urgent) {
      const key = `notified-${user?.id}-${task.id}`;
      if (localStorage.getItem(key)) continue;
      try {
        new Notification('Urgent task', { body: `${task.title} (due ${task.dueDate})` });
        localStorage.setItem(key, '1');
      } catch {
        // kuch mobile browsers ise allow nahi karte
      }
    }
  }, [urgent, permission, user?.id]);

  if (permission !== 'default') return null;

  return (
    <button onClick={() => Notification.requestPermission().then(setPermission)}>
      Enable notifications
    </button>
  );
}