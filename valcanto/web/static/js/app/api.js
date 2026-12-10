// Talks to the VALCANTO API. Same calls work on the Python and Rust servers.
export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

let onSignedOut = () => {};
export const whenSignedOut = (fn) => (onSignedOut = fn);

async function request(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith("/api/auth/")) onSignedOut();
    throw new ApiError(res.status, (data && data.error) || "Something went wrong. Try again in a moment.");
  }
  return data;
}

export const api = {
  get: (p) => request("GET", p),
  post: (p, b = {}) => request("POST", p, b),
  put: (p, b = {}) => request("PUT", p, b),
  del: (p) => request("DELETE", p),
};
