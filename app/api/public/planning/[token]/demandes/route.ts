import { NextResponse, type NextRequest } from "next/server";

import { statutsDemandes } from "@/lib/planning/public";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Où en sont les demandes du visiteur (en attente, acceptée, refusée) :
 * seulement celles dont il a gardé l'identifiant de lot sur son
 * téléphone. Jeton résolu côté serveur ; rien d'autre ne sort.
 */
export async function GET(req: NextRequest, props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params;
  if (!token || token.length < 16) return NextResponse.json({ ok: false, demandes: [] }, { status: 404 });
  const lots = (req.nextUrl.searchParams.get("lots") ?? "")
    .split(",")
    .map((l) => l.trim())
    .filter((l) => UUID_RE.test(l))
    .slice(0, 50);
  if (lots.length === 0) return NextResponse.json({ ok: true, demandes: [] });
  try {
    const demandes = await statutsDemandes(token, lots);
    return NextResponse.json({ ok: true, demandes }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false, demandes: [] }, { status: 503 });
  }
}
