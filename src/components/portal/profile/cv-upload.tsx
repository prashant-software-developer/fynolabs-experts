"use client";
// Profile → Resume → CV: the upload box, answering in place (9 Dec 2026, Prashant: "bug in profile when
// new resume upload"). Pick or drop a file and it uploads straight away; the CV card above refreshes
// and the answer shows here, without the page going blank or jumping back to the top.
import { uploadMyCvKeep } from "@/app/(portal)/me/profile/actions";
import { FileForm } from "@/components/ui/file-form";
import { UPLOAD_HINT } from "@/lib/upload-limit";

export function CvUploadForm({ hasCv }: { hasCv: boolean }) {
  return <FileForm action={uploadMyCvKeep} accept=".pdf,.doc,.docx,.txt,.rtf" label={hasCv ? "Upload a new CV" : "Upload your CV"} hint={UPLOAD_HINT} submitLabel="Upload CV" />;
}
