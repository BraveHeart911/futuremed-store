import { pool } from "@workspace/db";
import { validateUpload } from "./media-files";
import type { MaintenanceInput } from "@workspace/api-zod";

export const maintenanceModels = {
  candela: ["GentleLase Pro", "GentleYAG Pro", "GentleMax Pro", "GentleMAX Pro Pluse", "GentleLase Pro U"],
  lutronic: ["Spectra", "Spectra XT", "Spectra Hollywood", "Clarity II"],
} as const;

export function prepareMaintenance(input: MaintenanceInput) {
  const name = input.name.trim(), phone = input.phone.trim(), message = input.message?.trim() || null;
  const models: readonly string[] = maintenanceModels[input.manufacturer];
  if (!models?.includes(input.model) || input.model === "Clarity II")
    throw new Error("Unsupported or non-bookable model");
  if (name.length < 2 || phone.replace(/\D/g, "").length < 8) throw new Error("Invalid contact details");
  const photos = (input.photos ?? []).map(p => {
    if (p.data.length > 5592408 || p.data.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(p.data))
      throw new Error("Invalid image encoding");
    const data = Buffer.from(p.data, "base64");
    if (data.toString("base64") !== p.data) throw new Error("Non-canonical image encoding");
    if (data.length > 4 * 1024 * 1024) throw new Error("Image exceeds 4 MB");
    const file = validateUpload(data);
    if (file.kind !== "image") throw new Error("Photographs only");
    return { data, mime: file.mime, size: file.size };
  });
  if (photos.length > 3 || photos.reduce((sum, p) => sum + p.size, 0) > 8 * 1024 * 1024)
    throw new Error("At most 3 photos, 8 MB total");
  if (!message && photos.length === 0) throw new Error("A description or photograph is required");
  return {
    manufacturer: input.manufacturer, model: input.model, name, phone, message, photos,
    service: input.manufacturer === "candela" ? "candela-gentle" : "lutronic-spectra",
  };
}

/** No startup migration or schema push. A missing approved migration fails closed. */
export async function maintenanceSchemaReady(): Promise<boolean> {
  const { rows } = await pool.query(`SELECT
    to_regclass('public.maintenance_request_photos') IS NOT NULL
    AND (SELECT count(*) = 2 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'maintenance_requests' AND column_name IN ('manufacturer','model'))
    AND (SELECT count(*) = 2 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'maintenance_requests' AND column_name IN ('email','message') AND is_nullable = 'YES')
    AS ready`);
  return rows[0]?.ready === true;
}

/** Historical records remain readable before approval; email and image bytes are never in list responses. */
export async function listMaintenance(id?: number) {
  const ready = await maintenanceSchemaReady();
  const { rows } = await pool.query(`SELECT id,service,name,phone,message,status,created_at AS "createdAt",
    ${ready ? "manufacturer,model" : "NULL::text AS manufacturer,NULL::text AS model"}
    FROM maintenance_requests ${id ? "WHERE id=$1" : ""} ORDER BY id DESC LIMIT 200`, id ? [id] : []);
  const ids = rows.map(r => r.id);
  const photos = ready && ids.length ? (await pool.query(
    `SELECT id,request_id AS "requestId",mime,size FROM maintenance_request_photos WHERE request_id=ANY($1::integer[]) ORDER BY id`, [ids],
  )).rows : [];
  return rows.map(r => ({ ...r, photos: photos.filter(p => p.requestId === r.id)
    .map(p => ({ id: p.id, mime: p.mime, size: p.size, url: `/api/admin/maintenance/${r.id}/photos/${p.id}` })) }));
}
