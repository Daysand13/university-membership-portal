import "server-only";
import type { AppActor } from "@/lib/api/app-request";
import type { CvOwner } from "@/lib/services/cv-service";
import type { PurchaseOwner } from "@/lib/services/document-purchase-service";

/** Whose CV or letters these are, for a student or a graduate signed in to the app. */
export function documentOwners(actor: AppActor): { owner: CvOwner; purchase: PurchaseOwner } | null {
  if (actor.audience === "MEMBER") {
    return { owner: { kind: "member", id: actor.member.id }, purchase: { kind: "member", id: actor.member.id, email: actor.member.email } };
  }
  if (actor.audience === "ALUMNI") {
    return { owner: { kind: "alumni", id: actor.alumni.id }, purchase: { kind: "alumni", id: actor.alumni.id, email: actor.alumni.email } };
  }
  return null;
}
