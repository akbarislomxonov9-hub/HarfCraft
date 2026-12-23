import type { AuthUser } from '../shared/types';

// Server session Bearer token kept strictly in JS memory (never persisted in localStorage)
let sessionToken: string | null = null;
let authBackendMode: 'unknown' | 'server' | 'local' = 'unknown';

const LOCAL_USERS_KEY = 'harfcraft_local_users_v1';
const LAST_IDENTIFIER_KEY = 'harfcraft_last_identifier_v1';
const REMEMBERED_USER_KEY = 'harfcraft_remembered_user_v1';

interface LocalUserRecord {
  id: string;
  email: string;
  username: string;
  photoUrl?: string | null;
  salt: string;
  passwordHash: string;
  friends: string[];
  createdAt: number;
}

export function getAuthToken(): string | null {
  return sessionToken;
}

export function clearAuthSession(): void {
  sessionToken = null;
  clearRememberedUser();
}

export function getLastIdentifier(): string {
  try {
    return localStorage.getItem(LAST_IDENTIFIER_KEY) || '';
  } catch {
    return '';
  }
}

function saveLastIdentifier(value: string): void {
  try {
    if (value) localStorage.setItem(LAST_IDENTIFIER_KEY, value);
  } catch {
    // Ignore storage errors
  }
}

export function saveRememberedUser(user: AuthUser): void {
  try {
    // Store only public non-secret profile fields (never password hashes or tokens)
    const safe: AuthUser = {
      id: user.id,
      email: user.email,
      username: user.username,
      photoUrl: typeof user.photoUrl === 'string' ? user.photoUrl : null,
      friends: Array.isArray(user.friends) ? [...user.friends] : [],
      createdAt: user.createdAt,
    };
    localStorage.setItem(REMEMBERED_USER_KEY, JSON.stringify(safe));
    saveLastIdentifier(user.email || user.username);
  } catch {
    // Ignore storage errors
  }
}

export function loadRememberedUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(REMEMBERED_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (!parsed || typeof parsed.id !== 'string' || typeof parsed.username !== 'string' || typeof parsed.email !== 'string') {
      return null;
    }
    return {
      id: parsed.id,
      email: parsed.email,
      username: parsed.username,
      photoUrl: typeof parsed.photoUrl === 'string' ? parsed.photoUrl : null,
      friends: Array.isArray(parsed.friends) ? parsed.friends : [],
      createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function clearRememberedUser(): void {
  try {
    localStorage.removeItem(REMEMBERED_USER_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 20);
}

export function suggestUsernames(baseRaw: string, isTaken: (u: string) => boolean): string[] {
  const clean = (normalizeUsername(baseRaw) || 'player').slice(0, 13);
  const year = new Date().getFullYear();
  const candidates = [
    `${clean}_uz`,
    `${clean}_snow`,
    `${clean}${Math.floor(10 + Math.random() * 89)}`,
    `${clean}_craft`,
    `${clean}_${year}`,
    `${clean}_ice`,
    `${clean}_pro`,
  ];
  const results: string[] = [];
  const seen = new Set<string>();
  for (const cand of candidates) {
    const lower = cand.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    if (!isTaken(lower)) {
      results.push(cand);
    }
    if (results.length >= 4) break;
  }
  while (results.length < 4) {
    const extra = `${clean}${Math.floor(100 + Math.random() * 899)}`;
    if (!seen.has(extra.toLowerCase()) && !isTaken(extra.toLowerCase())) {
      seen.add(extra.toLowerCase());
      results.push(extra);
    }
  }
  return results;
}

function readLocalUsers(): LocalUserRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalUsers(list: LocalUserRecord[]): void {
  try {
    localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(list));
  } catch {
    // Storage quota or private mode fallback
  }
}

async function hashLocalPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < data.length; i++) {
    h ^= data[i];
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

function makeLocalSalt(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint8Array(12);
    crypto.getRandomValues(arr);
    return Array.from(arr).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function toPublicUser(rec: LocalUserRecord): AuthUser {
  return {
    id: rec.id,
    email: rec.email,
    username: rec.username,
    photoUrl: typeof rec.photoUrl === 'string' ? rec.photoUrl : null,
    friends: [...rec.friends],
    createdAt: rec.createdAt,
  };
}

async function tryApiJson(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: any } | null> {
  if (authBackendMode === 'local') return null;
  try {
    const res = await fetch(path, init);
    const ct = res.headers.get('content-type') || '';
    if (res.status === 404 || !ct.includes('application/json')) {
      // Static hosting (e.g., Vercel where Express backend isn't running)
      authBackendMode = 'local';
      return null;
    }
    const data = await res.json();
    authBackendMode = 'server';
    return { ok: res.ok, status: res.status, data };
  } catch {
    return null;
  }
}

export async function checkUsernameAvailability(
  rawUsername: string,
): Promise<{ available: boolean; suggestions: string[] }> {
  const username = normalizeUsername(rawUsername);
  if (username.length < 3) {
    return { available: false, suggestions: [] };
  }
  const api = await tryApiJson(`/api/auth/check-username?username=${encodeURIComponent(username)}`);
  if (api && api.ok) {
    return {
      available: Boolean(api.data.available),
      suggestions: Array.isArray(api.data.suggestions) ? api.data.suggestions : [],
    };
  }
  const users = readLocalUsers();
  const takenSet = new Set(users.map((u) => u.username.toLowerCase()));
  const available = !takenSet.has(username.toLowerCase());
  return {
    available,
    suggestions: available ? [] : suggestUsernames(username, (u) => takenSet.has(u)),
  };
}

export type AuthErrorCode = 'USERNAME_TAKEN' | 'EMAIL_TAKEN' | 'USER_NOT_FOUND' | 'WRONG_PASSWORD';

export interface AuthResult {
  ok: boolean;
  user?: AuthUser;
  error?: string;
  code?: AuthErrorCode;
  suggestions?: string[];
  mode?: 'server' | 'local';
}

export async function registerAccount(params: {
  email: string;
  password: string;
  username: string;
}): Promise<AuthResult> {
  const email = params.email.trim().toLowerCase();
  const username = normalizeUsername(params.username);
  const password = params.password.trim();

  if (!email.includes('@') || email.length < 5) {
    return { ok: false, error: "To'g'ri email manzil kiriting." };
  }
  if (username.length < 3) {
    return { ok: false, error: "Username kamida 3 ta belgidan iborat bo'lsin." };
  }
  if (password.length < 6) {
    return { ok: false, error: "Parol kamida 6 ta belgidan iborat bo'lsin." };
  }

  const api = await tryApiJson('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, username }),
  });
  if (api) {
    if (!api.ok) {
      return {
        ok: false,
        code: api.data?.code as AuthErrorCode | undefined,
        error: api.data?.error || "Ro'yxatdan o'tishda xatolik yuz berdi.",
        suggestions: Array.isArray(api.data?.suggestions) ? api.data.suggestions : [],
      };
    }
    sessionToken = typeof api.data.token === 'string' ? api.data.token : null;
    const user = api.data.user as AuthUser;
    saveLastIdentifier(user.email || user.username);
    return { ok: true, user, mode: 'server' };
  }

  // Seamless static Vercel fallback
  const users = readLocalUsers();
  const takenUsernames = new Set(users.map((u) => u.username.toLowerCase()));
  if (takenUsernames.has(username.toLowerCase())) {
    return {
      ok: false,
      code: 'USERNAME_TAKEN',
      error: "Bu username band! Boshqa qo'ying.",
      suggestions: suggestUsernames(username, (u) => takenUsernames.has(u)),
    };
  }
  if (users.some((u) => u.email.toLowerCase() === email)) {
    return {
      ok: false,
      code: 'EMAIL_TAKEN',
      error: "Bu email allaqachon ro'yxatdan o'tgan. 'Akkauntim bor' bo'limidan kiring.",
    };
  }
  const salt = makeLocalSalt();
  const passwordHash = await hashLocalPassword(password, salt);
  const rec: LocalUserRecord = {
    id: `usr_${makeLocalSalt().slice(0, 12)}`,
    email,
    username,
    salt,
    passwordHash,
    friends: [],
    createdAt: Date.now(),
  };
  users.push(rec);
  writeLocalUsers(users);
  sessionToken = `local_${rec.id}`;
  saveLastIdentifier(rec.email || rec.username);
  return { ok: true, user: toPublicUser(rec), mode: 'local' };
}

export async function loginAccount(params: {
  identifier: string;
  password: string;
}): Promise<AuthResult> {
  const identifier = params.identifier.trim().toLowerCase().replace(/^@+/, '');
  const password = params.password;
  const trimmedPassword = password.trim();
  if (!identifier || !password) {
    return { ok: false, error: "Email/username va parolni kiriting." };
  }

  const api = await tryApiJson('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  if (api) {
    if (api.ok) {
      sessionToken = typeof api.data.token === 'string' ? api.data.token : null;
      const user = api.data.user as AuthUser;
      saveLastIdentifier(user.email || user.username);
      return { ok: true, user, mode: 'server' };
    }

    // If account was originally created in local/Vercel mode, verify locally and migrate cleanly
    if (api.data?.code === 'USER_NOT_FOUND') {
      const localUsers = readLocalUsers();
      const localRec = localUsers.find((u) => u.email.toLowerCase() === identifier || u.username.toLowerCase() === identifier);
      if (localRec) {
        const h1 = await hashLocalPassword(password, localRec.salt);
        const h2 = trimmedPassword && trimmedPassword !== password ? await hashLocalPassword(trimmedPassword, localRec.salt) : '';
        if (h1 === localRec.passwordHash || h2 === localRec.passwordHash) {
          // Silently sync this verified local account onto the backend server
          const synced = await tryApiJson('/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: localRec.email, username: localRec.username, password: trimmedPassword || password }),
          });
          if (synced?.ok) {
            sessionToken = typeof synced.data.token === 'string' ? synced.data.token : null;
            const user = synced.data.user as AuthUser;
            saveLastIdentifier(user.email || user.username);
            return { ok: true, user, mode: 'server' };
          }
          sessionToken = `local_${localRec.id}`;
          saveLastIdentifier(localRec.email || localRec.username);
          return { ok: true, user: toPublicUser(localRec), mode: 'local' };
        }
        return {
          ok: false,
          code: 'WRONG_PASSWORD',
          error: "Parol noto'g'ri kiritildi. Ko'z belgisini bosib parolni tekshiring.",
        };
      }
    }

    return {
      ok: false,
      code: api.data?.code as AuthErrorCode | undefined,
      error: api.data?.error || "Email/username yoki parol noto'g'ri.",
    };
  }

  const users = readLocalUsers();
  const rec = users.find((u) => u.email.toLowerCase() === identifier || u.username.toLowerCase() === identifier);
  if (!rec) {
    return {
      ok: false,
      code: 'USER_NOT_FOUND',
      error: "Bu email yoki username bilan hisob topilmadi. Avval ro'yxatdan o'ting!",
    };
  }
  const hashed = await hashLocalPassword(password, rec.salt);
  const hashedTrimmed = trimmedPassword && trimmedPassword !== password ? await hashLocalPassword(trimmedPassword, rec.salt) : '';
  if (hashed !== rec.passwordHash && hashedTrimmed !== rec.passwordHash) {
    return {
      ok: false,
      code: 'WRONG_PASSWORD',
      error: "Parol noto'g'ri kiritildi. Ko'z belgisini bosib parolni tekshiring.",
    };
  }
  sessionToken = `local_${rec.id}`;
  saveLastIdentifier(rec.email || rec.username);
  return { ok: true, user: toPublicUser(rec), mode: 'local' };
}

export async function persistLocalFriend(myUsername: string, friendUsername: string): Promise<void> {
  if (authBackendMode === 'server' && sessionToken) {
    await tryApiJson('/api/auth/friends', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ friendUsername }),
    });
    return;
  }
  const users = readLocalUsers();
  const me = users.find((u) => u.username.toLowerCase() === myUsername.toLowerCase());
  if (me && !me.friends.some((f) => f.toLowerCase() === friendUsername.toLowerCase())) {
    me.friends.push(friendUsername);
    writeLocalUsers(users);
  }
}

export async function removeFriend(myUsername: string, friendUsername: string): Promise<void> {
  if (authBackendMode === 'server' && sessionToken) {
    await tryApiJson('/api/auth/friends/remove', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ friendUsername }),
    });
  }
  const users = readLocalUsers();
  const me = users.find((u) => u.username.toLowerCase() === myUsername.toLowerCase());
  if (me) {
    me.friends = me.friends.filter((f) => f.toLowerCase() !== friendUsername.toLowerCase());
    writeLocalUsers(users);
  }
}

export async function updateProfilePhoto(username: string, photoUrl: string | null): Promise<string | null> {
  if (authBackendMode === 'server' && sessionToken) {
    await tryApiJson('/api/auth/profile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionToken}`,
      },
      body: JSON.stringify({ photoUrl }),
    });
  }
  const users = readLocalUsers();
  const me = users.find((u) => u.username.toLowerCase() === username.toLowerCase());
  if (me) {
    me.photoUrl = photoUrl;
    writeLocalUsers(users);
  }
  return photoUrl;
}
