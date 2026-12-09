import { NextRequest, NextResponse } from "next/server"
import { getBackendUrl } from "@/lib/backend-url"

const API_URL =
  getBackendUrl()

export async function POST(req: NextRequest) {
  const token = req.cookies.get("access_token")?.value
  if (!token) {
    return NextResponse.json({ detail: "No autorizado." }, { status: 401 })
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ detail: "Cuerpo inválido." }, { status: 400 })
  }

  const inspectionId =
    typeof body === "object" && body !== null && "inspection_id" in body
      ? body.inspection_id
      : undefined
  if (!inspectionId) {
    return NextResponse.json({ detail: "inspection_id requerido." }, { status: 400 })
  }

  try {
    const response = await fetch(`${API_URL}/api/vehicle/inspection/${inspectionId}/generate_pdf`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({}),
    })

    const responseHeaders = Object.fromEntries(response.headers.entries())
    delete responseHeaders["content-length"]
    const responseBody = await response.text()
    const responseContentType = response.headers.get("content-type") ?? ""

    if (responseContentType.includes("application/json")) {
      try {
        const parsedBody = JSON.parse(responseBody)
        return NextResponse.json(parsedBody, {
          status: response.status,
          headers: responseHeaders,
        })
      } catch {
        return new Response(responseBody, {
          status: response.status,
          headers: responseHeaders,
        })
      }
    }

    return new Response(responseBody, {
      status: response.status,
      headers: responseHeaders,
    })
  } catch (error) {
    console.error("Vehicle inspection PDF proxy failed:", error)
    return NextResponse.json(
      { detail: "No se pudo conectar con el backend de inspección. Revisa BACKEND_URL o el estado del servidor." },
      { status: 502 },
    )
  }
}
