/** Production wiring for the PDF download route (server only). */
import { REPORTS_BUCKET } from "@/lib/seal/files-supabase";
import { PgSealStore } from "@/lib/seal/store-pg";
import { getRequestUser, serviceClient } from "@/lib/supabase/server";
import type { DownloadDeps } from "./download";

export function productionDownloadDeps(): DownloadDeps {
  const store = new PgSealStore();
  return {
    getUser: getRequestUser,
    findBusinessByOwner: (ownerId) => store.findBusinessByOwner(ownerId),
    getReport: (businessId, period) => store.getReport(businessId, period),
    readFile: async (path) => {
      const { data, error } = await serviceClient().storage.from(REPORTS_BUCKET).download(path);
      if (error || !data) throw new Error("PDF tidak bisa dibaca dari Storage.");
      return new Uint8Array(await data.arrayBuffer());
    },
    log: (message) => console.error(`[tera:pdf] ${message}`),
  };
}
