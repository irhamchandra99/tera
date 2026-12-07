/**
 * Report PDFs in the private Storage bucket `reports` (SPEC 4, CLAUDE.md rule 3).
 * Upload never overwrites: a PDF is stored once at seal time.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { ReportFiles } from "./types";

export const REPORTS_BUCKET = "reports";

export class SupabaseReportFiles implements ReportFiles {
  constructor(private readonly client: SupabaseClient<Database>) {}

  async upload(path: string, bytes: Uint8Array): Promise<void> {
    const { error } = await this.client.storage
      .from(REPORTS_BUCKET)
      .upload(path, bytes, { contentType: "application/pdf", upsert: false });
    if (error) throw new Error(`Unggah PDF gagal: ${error.message}`);
  }

  async remove(path: string): Promise<void> {
    const { error } = await this.client.storage.from(REPORTS_BUCKET).remove([path]);
    if (error) throw new Error(`Hapus PDF gagal: ${error.message}`);
  }
}
