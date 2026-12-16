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
} from 'lucide-react'; // npm i lucide-react
import { useAuth } from '../auth/AuthContext';
import { menu } from '../permissions';
import UrgentBar from './UrgentBar';

// menu ke label ke hisaab se icon (label alag ho to yahan badal lein)
const icons: Record<string, typeof Circle> = {
  Dashboard: LayoutDashboard,
  Tasks: CheckSquare,
  'Create Task': PlusCircle,
  Chat: MessageSquare,
  Organization: Users,
};

export default function Layout() {
  const { user, logout } = useAuth();
  if (!user) return null;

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
                // NavLink khud "active" class laga deta hai
                <NavLink key={item.path} to={item.path} end className="side-link">
                  <Icon className="icon" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
        </nav>

        <div className="side-profile">
          <img
            className="avatar"
            src={(user as any).avatar || '/avatar-placeholder.png'}
            alt=""
          />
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
    </div>
  );
}