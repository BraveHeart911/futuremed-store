import { test } from "node:test";
import assert from "node:assert/strict";
import { RequestMaintenanceBody } from "@workspace/api-zod";
import { maintenanceModels, prepareMaintenance } from "./maintenance-requests";

const input = { manufacturer: "candela" as const, model: "GentleLase Pro", name: "Test customer", phone: "+966500000001", message: "E12 intermittent fault" };
const photo = { data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN8sAAAAASUVORK5CYII=" };
test("maintenance: exact nine models, owner spelling preserved, Clarity II non-bookable", () => {
  assert.equal(Object.values(maintenanceModels).flat().length, 9);
  for (const [manufacturer, models] of Object.entries(maintenanceModels))
    for (const model of models) {
      const data = { ...input, manufacturer: manufacturer as "candela" | "lutronic", model };
      if (model === "Clarity II") assert.throws(() => prepareMaintenance(data));
      else assert.equal(prepareMaintenance(data).model, model);
    }
  assert.throws(() => prepareMaintenance({ ...input, model: "GentleMAX Pro Plus" }));
  assert.throws(() => prepareMaintenance({ ...input, model: "Spectra XT" }));
});
test("maintenance: no email required; text OR original photo OR both", () => {
  assert.equal(RequestMaintenanceBody.safeParse(input).success, true);
  assert.equal(prepareMaintenance(input).photos.length, 0);
  assert.equal(prepareMaintenance({ ...input, message: "", photos: [photo] }).message, null);
  assert.equal(prepareMaintenance({ ...input, photos: [photo] }).photos[0].mime, "image/png");
  assert.throws(() => prepareMaintenance({ ...input, message: " " }));
  assert.throws(() => prepareMaintenance({ ...input, phone: "no-phone" }));
});
test("maintenance: reject SVG, malformed base64, oversized files and excessive attachments", () => {
  assert.throws(() => prepareMaintenance({ ...input, photos: [{ data: Buffer.from("<svg/>").toString("base64") }] }));
  assert.throws(() => prepareMaintenance({ ...input, photos: [{ data: "%%%%" }] }));
  assert.throws(() => prepareMaintenance({ ...input, photos: [{ data: Buffer.alloc(4194305).toString("base64") }] }));
  assert.throws(() => prepareMaintenance({ ...input, photos: [photo, photo, photo, photo] }));
  assert.equal(RequestMaintenanceBody.safeParse({ ...input, photos: [photo, photo, photo, photo] }).success, false);
});
