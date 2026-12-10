import { NextResponse, type NextRequest } from "next/server";

import { repondreLotPlanningAction } from "@/lib/actions/planning-partage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Réponse à une demande de planning depuis les boutons de la
 * notification push (service worker) : session de l'artisan par les
 * cookies (le middleware renvoie 401 sans session), lot et réponse.
 */
export async function POST(req: NextRequest) {
  let corps: { lot_id?: unknown; reponse?: unknown };
  try {
    corps = (await req.json()) as { lot_id?: unknown; reponse?: unknown };
  } catch {
    return NextResponse.json({ ok: false, error: "Requête illisible." }, { status: 400 });
  }
  const reponse = corps.reponse === "acceptee" || corps.reponse === "refusee" ? corps.reponse : null;
  if (typeof corps.lot_id !== "string" || !reponse) return NextResponse.json({ ok: false, error: "Demande invalide." }, { status: 400 });
  const res = await repondreLotPlanningAction(corps.lot_id, reponse);
  if (!res.ok) return NextResponse.json({ ok: false, error: res.error }, { status: res.error === "Non authentifié." ? 401 : 409 });
  return NextResponse.json({ ok: true, nombre: res.data });
}
