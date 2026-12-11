import { NextRequest, NextResponse } from "next/server";
import { getBackendUrl } from "@/lib/backend-url";

const API_URL = getBackendUrl();

export async function proxyChatRequest(req: NextRequest) {
  const token = req.cookies.get("access_token")?.value;
  if (!token) return NextResponse.json({ detail: "No autorizado." }, { status: 401 });

  const path = req.nextUrl.pathname.replace(/^\/api\/chat/, "") || "/";
  const target = `${API_URL}/api/chat${path}${req.nextUrl.search}`;
  const headers = new Headers({
    Authorization: `Bearer ${token}`,
    Accept: req.headers.get("accept") || "application/json",
  });
  const contentType = req.headers.get("content-type");
  let body: BodyInit | undefined;

  if (req.method !== "GET" && req.method !== "HEAD") {
    if (contentType?.startsWith("multipart/form-data")) {
      body = await req.formData();
    } else {
      if (contentType) headers.set("Content-Type", contentType);
      body = await req.text();
    }
  }

  const response = await fetch(target, {
    method: req.method,
    headers,
    body,
    cache: "no-store",
  });
  const responseHeaders = new Headers();
  for (const name of ["content-type", "content-disposition", "cache-control"]) {
    const value = response.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }

  if (response.headers.get("content-type")?.includes("text/event-stream")) {
    responseHeaders.set("Cache-Control", "no-cache, no-transform");
    responseHeaders.set("Connection", "keep-alive");
    responseHeaders.set("X-Accel-Buffering", "no");
    return new NextResponse(response.body, {
      status: response.status,
      headers: responseHeaders,
    });
  }

  if (!responseHeaders.has("content-type")) {
    responseHeaders.set("Content-Type", "application/json");
  }
  return new NextResponse(await response.arrayBuffer(), {
    status: response.status,
    headers: responseHeaders,
  });
}
