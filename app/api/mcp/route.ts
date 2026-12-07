import { traiterRequeteMcp } from "@/lib/mcp/route-handler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Connecteur Claude : jeton en en-tête `Authorization: Bearer …` (Claude Code, scripts). */
function traiter(request: Request) {
  return traiterRequeteMcp(request);
}

export { traiter as GET, traiter as POST, traiter as DELETE };
