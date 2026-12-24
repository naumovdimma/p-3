// Only standalone development needs a child backend. Amazi manages its own
// process when Vite has an explicit proxy target, even during a restart.
export async function shouldStartBackend(env, request = fetch) {
  if (env.BACKEND_PROXY_URL || env.BACKEND_DEVELOPMENT_URL) return false;
  try {
    await request("http://127.0.0.1:8000/health", {
      method: "HEAD",
      redirect: "manual",
      signal: AbortSignal.timeout(1000),
    });
    // Any HTTP status means the port is occupied, even while PHP is starting.
    return false;
  } catch (error) {
    // A slow or restarting server must not trigger a competing copy.
    return error?.cause?.code === "ECONNREFUSED";
  }
}
