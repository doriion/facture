import { NextResponse, type NextRequest } from "next/server";

import { annulerDemande, statutsDemandes } from "@/lib/planning/public";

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

/**
 * Le visiteur annule une de ses demandes en attente : l'identifiant de
 * lot (connu de lui seul) et la date. Rien d'autre ne peut être retiré.
 */
export async function DELETE(req: NextRequest, props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params;
  if (!token || token.length < 16) return NextResponse.json({ ok: false }, { status: 404 });
  let corps: { lot_id?: unknown; date?: unknown };
  try {
    corps = (await req.json()) as { lot_id?: unknown; date?: unknown };
  } catch {
    return NextResponse.json({ ok: false, error: "Requête illisible." }, { status: 400 });
  }
  const lotId = typeof corps.lot_id === "string" && UUID_RE.test(corps.lot_id) ? corps.lot_id : null;
  const date = typeof corps.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(corps.date) ? corps.date : null;
  if (!lotId || !date) return NextResponse.json({ ok: false, error: "Demande invalide." }, { status: 400 });
  try {
    const res = await annulerDemande(token, lotId, date);
    if (!res.ok) return NextResponse.json({ ok: false, error: "Ce lien n'est plus valable." }, { status: 404 });
    if (!res.annulee) return NextResponse.json({ ok: false, error: "Cette demande a déjà reçu une réponse." }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Service momentanément indisponible — réessayez dans quelques minutes." }, { status: 503 });
  }
}
