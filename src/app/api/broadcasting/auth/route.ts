import { getSession } from "@/auth/session";
import { authorizeSubscription } from "@/kit/realtime";

/**
 * Signs private and presence channel subscriptions for the browser (pusher-js posts here).
 * The rules live in src/channels.ts.
 */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 403 });

  const form = await readBody(req);
  const socketId = form.get("socket_id");
  const channel = form.get("channel_name");
  if (!socketId || !/^\d+\.\d+$/.test(socketId) || !channel) {
    return Response.json({ error: "socket_id and channel_name are required" }, { status: 400 });
  }

  const result = await authorizeSubscription(session.user, socketId, channel);
  if (!result.ok) return Response.json({ error: result.reason }, { status: result.status });
  return Response.json(result.auth);
}

async function readBody(req: Request): Promise<Map<string, string>> {
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const json = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    return new Map(Object.entries(json).map(([k, v]) => [k, String(v)]));
  }
  const params = new URLSearchParams(await req.text());
  return new Map(params.entries());
}
