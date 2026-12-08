import path from "node:path";
import { storage } from "@/kit/storage";
import { verify } from "@/kit/storage/signing";

const types: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".json": "application/json",
};

/** Serves files for STORAGE_DRIVER=local. Private files need a signed URL. */
export async function GET(request: Request, { params }: RouteContext<"/api/files/[...path]">) {
  const segments = (await params).path;
  // Segments are already URL-decoded, so "..%2f" arrives as "../". Reject anything that could
  // escape the "public/" prefix before the visibility check below.
  if (segments.some((s) => s === "" || s === "." || s === ".." || /[\\/\0]/.test(s))) {
    return new Response("Bad request", { status: 400 });
  }
  const key = segments.join("/");
  if (!key.startsWith("public/")) {
    const url = new URL(request.url);
    const ok = verify(key, Number(url.searchParams.get("expires")), url.searchParams.get("signature") ?? "");
    if (!ok) return new Response("Forbidden", { status: 403 });
  }
  const body = await storage.get(key);
  if (!body) return new Response("Not found", { status: 404 });
  const ext = path.extname(key).toLowerCase();
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": types[ext] ?? "application/octet-stream",
      "Cache-Control": key.startsWith("public/") ? "public, max-age=31536000, immutable" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ...(ext === ".svg" ? { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" } : {}),
    },
  });
}
