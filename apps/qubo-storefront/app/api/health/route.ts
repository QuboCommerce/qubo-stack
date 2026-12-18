/**
 * Liveness probe for the dev runner and uptime checks. It renders nothing, so
 * polling it every few seconds costs no page render (polling `/` grew Next
 * dev's heap until the kernel killed it).
 */
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ ok: true });
}
