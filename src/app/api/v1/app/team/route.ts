import { appJson } from "@/lib/api/app-request";
import { getActiveTeamMembers } from "@/lib/services/content-service";
import { getHonorRoll } from "@/lib/services/patron-finance-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The executive and the patrons, with their photos: the same people, in
 * the same order, as the About page. Open without signing in, as that page
 * is.
 */
export async function GET() {
  const [leadership, patrons, honorRoll] = await Promise.all([
    getActiveTeamMembers("LEADERSHIP"),
    getActiveTeamMembers("PATRON"),
    getHonorRoll(),
  ]);
  const shape = (t: (typeof leadership)[number]) => ({
    id: t.id,
    name: t.name,
    position: t.position,
    photoUrl: t.photoUrl,
    bio: t.bio,
  });
  return appJson({
    leadership: leadership.map(shape),
    patrons: patrons.map(shape),
    // Patrons who have given, as the public Patrons page thanks them.
    honorRoll: honorRoll.map((p) => ({ id: p.patronId, name: p.name, organization: p.organization })),
  });
}
