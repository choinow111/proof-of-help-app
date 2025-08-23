// lib/callAdmin.js
import { supabase } from './supabase';

function inferFunctionsBase() {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  if (!url) return '';
  const ref = url.replace('https://', '').replace('.supabase.co', '');
  return `https://${ref}.functions.supabase.co`;
}
const FUNCTIONS_BASE = process.env.EXPO_PUBLIC_FUNCTIONS_BASE || inferFunctionsBase();
const BASE = `${FUNCTIONS_BASE}/admin-tasks`;

function safeJson(text) { try { return JSON.parse(text); } catch { return null; } }
function normalizeList(p) {
  if (Array.isArray(p)) return p;
  if (p?.data && Array.isArray(p.data)) return p.data;
  if (p?.items && Array.isArray(p.items)) return p.items;
  return [];
}

async function authHeader() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('로그인이 필요합니다.');
  return {
    Authorization: `Bearer ${session.access_token}`,
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
}

async function fetchWithAuth(url, init) {
  let headers;
  try { headers = await authHeader(); } catch {}
  let res = await fetch(url, { ...init, headers: { ...(headers || {}), ...(init?.headers || {}) } });
  if (res.status === 401) {
    await supabase.auth.refreshSession();
    try { headers = await authHeader(); } catch {}
    res = await fetch(url, { ...init, headers: { ...(headers || {}), ...(init?.headers || {}) } });
  }
  const text = await res.text();
  const json = safeJson(text);
  if (!res.ok) {
    const msg = json?.error || json?.message || text || `HTTP ${res.status}`;
    throw new Error(`[${res.status}] ${msg}`);
  }
  return json ?? text;
}

// 목록(GET) — q, all=true 지원
export async function adminListTasks(q, all = false) {
  const params = [];
  if (q) params.push(`q=${encodeURIComponent(q)}`);
  if (all) params.push('all=true');
  const url = params.length ? `${BASE}?${params.join('&')}` : BASE;
  const json = await fetchWithAuth(url, { method: 'GET' });
  return normalizeList(json);
}

export async function adminCreateTask(input) {
  return fetchWithAuth(BASE, { method: 'POST', body: JSON.stringify(input) });
}

export async function adminUpdateTask(id, input) {
  return fetchWithAuth(BASE, { method: 'PATCH', body: JSON.stringify({ id, ...input }) });
}

// DELETE: DELETE body 무시 이슈 회피 위해 ?id= 사용
export async function adminDeleteTask(id) {
  const url = `${BASE}?id=${encodeURIComponent(id)}`;
  return fetchWithAuth(url, { method: 'DELETE' });
}