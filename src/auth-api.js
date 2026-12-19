import { resolveApiUrl } from "./api-origin.js";

const AUTH_TOKEN_KEY = "auctionAuthToken";
const UNIFIED_AUTH = import.meta.env.VITE_UNIFIED_AUTH === "true";
const UNIFIED_SIGN_IN_URL = "/signin-with-chatgpt?return_to=%2Fonbid%2F";

export function getAuthToken() {
  if (UNIFIED_AUTH) return "unified-session";
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setAuthToken(token) {
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

async function authRequest(path, options = {}) {
  const token = getAuthToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(resolveApiUrl(path), {
    ...options,
    headers,
    signal: options.signal || AbortSignal.timeout(15000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(String(payload.message || "요청에 실패했습니다."));
  }
  return payload;
}

// Embedded in edgauction.com the board lives on the server; standalone it stays in this browser.
export const SERVER_BOARD = UNIFIED_AUTH;

export function fetchBoard() {
  return authRequest("/api/onbid-board");
}

export function postBoard(body) {
  return authRequest("/api/onbid-board", { method: "POST", body: JSON.stringify(body) });
}

export async function authSignup({ email, name, password }) {
  if (UNIFIED_AUTH) {
    window.location.assign(UNIFIED_SIGN_IN_URL);
    return { member: null };
  }
  const payload = await authRequest("/api/auth/signup", {
    method: "POST",
    body: JSON.stringify({ email, name, password }),
  });
  setAuthToken(payload.token);
  return payload;
}

export async function authLogin({ email, password }) {
  if (UNIFIED_AUTH) {
    window.location.assign(UNIFIED_SIGN_IN_URL);
    return { member: null };
  }
  const payload = await authRequest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  setAuthToken(payload.token);
  return payload;
}

export async function authMe() {
  if (UNIFIED_AUTH) {
    const payload = await authRequest("/api/account");
    if (!payload.authenticated || !payload.user) return { member: null };
    return {
      member: {
        id: payload.user.email,
        name: payload.user.name || payload.user.email,
        email: payload.user.email,
        joinedAt: "",
        role: payload.user.admin ? "admin" : "member",
        loginCount: 1,
      },
    };
  }
  return authRequest("/api/auth/me");
}

export async function authLogout() {
  if (UNIFIED_AUTH) {
    window.location.assign("/");
    return;
  }
  try {
    await authRequest("/api/auth/logout", { method: "POST", body: "{}" });
  } finally {
    setAuthToken("");
  }
}

export async function fetchMembers() {
  if (UNIFIED_AUTH) return [];
  const payload = await authRequest("/api/auth/members");
  return payload.members || [];
}

export async function patchMember(id, body) {
  if (UNIFIED_AUTH) throw new Error("통합 관리자 화면에서 회원을 관리해 주세요.");
  const payload = await authRequest(`/api/auth/members/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
  return payload.member;
}

export async function removeMember(id) {
  if (UNIFIED_AUTH) throw new Error("통합 관리자 화면에서 회원을 관리해 주세요.");
  await authRequest(`/api/auth/members/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
