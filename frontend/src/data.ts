// import type { User } from './types';

// export const users: User[] = [
//   { id: 'u1', name: 'Farhad Hussain', role: 'director', departments: ['All'] },
//   { id: 'u2', name: 'Reyan Khan', role: 'manager', departments: ['Market Place', 'Tech'] },
//   { id: 'u3', name: 'Khusaib Alam', role: 'manager', departments: ['Marketing']},
//   { id: 'u4', name: 'Shabnam Pathan', role: 'teamLeader', departments: ['Marketing', 'Creative'] },
//   { id: 'u5', name: 'Sahil', role: 'teamLeader', departments: ['Customer Support']},
//   { id: 'u6', name: 'Mohit Kumar', role: 'executive', departments: ['Creative'] },
//   { id: 'u7', name: 'Badal Mahto', role: 'executive', departments: ['Marketing'] },
//   { id: 'u8', name: 'Payal Kumari', role: 'executive', departments: ['Marketing']},
//   { id: 'u9', name: 'Anjali Kumari', role: 'executive', departments: ['Marketing']},
//   { id: 'u10', name: 'Gauri Devi', role: 'executive', departments: ['Marketing']},
//   { id: 'u11', name: 'Nikel kumar', role: 'executive', departments: ['Custumor Support']},
//   { id: 'u12', name: 'Priya kumari', role: 'executive', departments: ['Customor Support']},
//   { id: 'u13', name: 'Samreen Parween', role: 'executive', departments: ['Customor Support']},
//   { id: 'u14', name: 'Priyanka Devi', role: 'executive', departments: ['Warehouse']},
//   { id: 'u15', name: 'Doli Di', role: 'executive', departments: ['Warehouse']},
//   { id: 'u16', name: 'Minakshi Josi', role: 'executive', departments: ['Warehouse']},
//   { id: 'u17', name: 'Suman Kumari', role: 'executive', departments: ['Warehouse']},
//   { id: 'u18', name: 'Visal Josi', role: 'manager', departments: ['Warehouse']},
//   { id: 'u19', name: 'Musharraf', role: 'executive', departments: ['Tech']}
// ];


import type { User } from './types';

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:5000';
const API = `${BASE_URL}/api/users`;

export type AppUser = User & { email?: string };

// Login ke baad database se bharta hai
export const users: AppUser[] = [];

let pendingLoad: Promise<void> | null = null;

export async function loadUsers() {
  if (pendingLoad) return pendingLoad;

  pendingLoad = (async () => {
    const res = await fetch(API, {
      headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
    });
    if (!res.ok) throw new Error('Users load nahi huye');
    const data: { users: AppUser[] } = await res.json();
    users.splice(0, users.length, ...data.users);
  })().finally(() => {
    pendingLoad = null;
  });

  return pendingLoad;
}