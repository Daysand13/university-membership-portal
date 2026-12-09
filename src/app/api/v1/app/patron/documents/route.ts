import { type NextRequest } from "next/server";
import { appError, appFieldErrors, appJson, requireAppAudience } from "@/lib/api/app-request";
import { checkRateLimit } from "@/lib/rate-limit";
import { createPatronDocument, deletePatronDraft, listPatronLibrary, listPatronUploads } from "@/lib/services/document-service";
import { adoptPatronDocumentUpload, EnrollmentUploadError } from "@/lib/services/enrollment-upload-service";
import { notifyAdminsOfPatronDocument } from "@/lib/services/patron-portal-notification-service";
import { patronDocumentSchema } from "@/lib/validations/patron-portal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The patrons' governance library, and the documents a patron has shared
 * with the executive. Uploading takes a ticket from /patron/upload first;
 * opening a document goes through /files/link.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAppAudience(request, "PATRON");
  if ("response" in auth) return auth.response;
  const search = request.nextUrl.searchParams.get("q")?.trim() || undefined;
  const [documents, uploads] = await Promise.all([listPatronLibrary({ search }), listPatronUploads(auth.actor.patron.id)]);
  return appJson({
    documents: documents.map((d) => ({
      id: d.id,
      title: d.title,
      description: d.description,
      category: d.category?.name ?? "Other documents",
      createdAt: d.createdAt.toISOString(),
    })),
    uploads: uploads.map((d) => ({
      id: d.id,
      title: d.title,
      description: d.description,
      status: d.status,
      statusLabel: d.status === "PUBLISHED" ? "Shared with patrons" : d.status === "ARCHIVED" ? "Not shared" : "Waiting for the executive",
      canDelete: d.status === "DRAFT",
      createdAt: d.createdAt.toISOString(),
    })),
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireAppAudience(request, "PATRON");
  if ("response" in auth) return auth.response;
  const { patron } = auth.actor;
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;

  if (body.action === "delete" && typeof body.id === "string") {
    await deletePatronDraft({ patronId: patron.id, documentId: body.id });
    return appJson({ message: "Removed." });
  }
  if (body.action === "upload") {
    const parsed = patronDocumentSchema.safeParse({ title: body.title, description: body.description ?? "" });
    if (!parsed.success) return appFieldErrors(parsed.error.flatten().fieldErrors);
    const limit = await checkRateLimit(`patron-document:${patron.id}`, { max: 20, windowSeconds: 3600 });
    if (!limit.allowed) return appError("Please wait a while and try again.", 429, "rate_limited");
    const token = typeof body.fileToken === "string" ? body.fileToken : "";
    if (!token) return appFieldErrors({ file: ["Attach the document first."] });
    let upload;
    try {
      upload = await adoptPatronDocumentUpload(token);
    } catch (err) {
      if (err instanceof EnrollmentUploadError) return appFieldErrors({ file: [err.message] });
      throw err;
    }
    if (!upload) return appError("File storage isn't available right now. Please try again later.", 503, "storage_unavailable");
    const document = await createPatronDocument({
      patronId: patron.id,
      title: parsed.data.title,
      description: parsed.data.description || null,
      file: upload,
    });
    await notifyAdminsOfPatronDocument({ document, patron });
    return appJson({ message: "Sent. The executive will review it before it's shared." });
  }
  return appError("What should happen?", 400);
}
