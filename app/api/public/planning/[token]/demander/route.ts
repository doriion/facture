import { NextResponse, type NextRequest } from "next/server";
import * as Sentry from "@sentry/nextjs";

import { demandePlanningSchema } from "@/lib/planning-partage";
import { demanderJours } from "@/lib/planning/public";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Demande PUBLIQUE de jours depuis le lien de planning partagé (aucun
 * compte) : le jeton est résolu côté serveur (service role), chaque
 * jour revérifié contre l'agenda, puis la demande mise en attente.
 */
export async function POST(req: NextRequest, props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params;
  if (!token || token.length < 16) {
    return NextResponse.json({ ok: false, error: "Lien invalide." }, { status: 404 });
  }
  let corps: unknown;
  try {
    corps = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Requête illisible." }, { status: 400 });
  }
  const parsed = demandePlanningSchema.safeParse(corps);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Demande invalide." }, { status: 400 });
  }
  try {
    const res = await demanderJours(token, parsed.data);
    if (!res.ok) return NextResponse.json({ ok: false, error: res.error }, { status: res.code });
    return NextResponse.json({ ok: true, jours: res.jours, lot_id: res.lot_id, couleur: res.couleur });
  } catch (e) {
    Sentry.captureException(e, { tags: { route: "planning/demander" } });
    return NextResponse.json(
      { ok: false, error: "Service momentanément indisponible — réessayez dans quelques minutes." },
      { status: 503 },
    );
  }
}
