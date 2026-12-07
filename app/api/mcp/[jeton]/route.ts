import { traiterRequeteMcp } from "@/lib/mcp/route-handler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Connecteur Claude : URL secrète `/api/mcp/<jeton>` (claude.ai, application mobile). */
async function traiter(request: Request, ctx: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await ctx.params;
  return traiterRequeteMcp(request, jeton);
}

export { traiter as GET, traiter as POST, traiter as DELETE };
