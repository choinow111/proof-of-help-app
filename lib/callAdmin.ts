// lib/callAdmin.ts
import { supabase } from './supabase';

// 1) .env 에서 Functions BASE 읽기 (예: https://<ref>.functions.supabase.co)
const FUNCTIONS_BASE =
  process.env.EXPO_PUBLIC_FUNCTIONS_BASE
  // 혹시 .env를 안 넣었어도 동작하도록, SUPABASE_URL에서 ref를 추출해 만들기
  ?? (() => {
    const url = process.env.EXPO_PUBLIC_SUPABASE_URL; // https://<ref>.supabase.co
    if (!url) return '';
    const ref = url.replace('https://', '').replace('.supabase.co', '');
    return `https://${ref}.functions.supabase.co`;
  })();

const BASE = `${FUNCTIONS_BASE}/admin-tasks`;

async function authHeader() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('관리자 로그인이 필요합니다.');
  return {
    Authorization: `Bearer ${session.access_token}`,
    'Content-Type': 'application/json',
  };
}

export async function adminListTasks(q?: string) {
  const headers = await authHeader();
  const url = q ? `${BASE}?q=${encodeURIComponent(q)}` : BASE;
  const res = await fetch(url, { headers });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || 'list failed');
  return body.data;
}

export async function adminCreateTask(input: { title: string; duration: number; interest: string; is_active?: boolean }) {
  const headers = await authHeader();
  const res = await fetch(BASE, { method: 'POST', headers, body: JSON.stringify(input) });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || 'create failed');
  return body.data;
}

export async function adminUpdateTask(id: number, input: { title: string; duration: number; interest: string; is_active?: boolean }) {
  const headers = await authHeader();
  const res = await fetch(`${BASE}/${id}`, { method: 'PUT', headers, body: JSON.stringify(input) });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || 'update failed');
  return body.data;
}

export async function adminDeleteTask(id: number) {
  const headers = await authHeader();
  const res = await fetch(`${BASE}/${id}`, { method: 'DELETE', headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'delete failed');
  return true;
}