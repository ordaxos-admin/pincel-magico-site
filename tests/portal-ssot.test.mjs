import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { SCHOOL_ROLES } from "../src/lib/school-domain.ts";
import { PORTAL_AREAS, getAccessibleAreas, getPortalArea, getPortalAreaByRole, portalAreaHref } from "../src/lib/portal-areas.ts";
import { ICON_PATHS } from "../src/lib/icon-paths.ts";
import { getStatusTone } from "../src/lib/status-tone.ts";
import { SCHOOL_PROFILE, SCHOOL_MAPS_URL, SCHOOL_MAPS_EMBED_URL, SCHOOL_WAZE_URL } from "../src/lib/school-profile.ts";
import { getSchoolBySlug } from "../src/lib/schools.ts";

test("every school role has exactly one portal area", () => {
  for (const role of SCHOOL_ROLES) {
    assert.equal(PORTAL_AREAS.filter((area) => area.role === role).length, 1, role);
  }
  assert.equal(PORTAL_AREAS.length, SCHOOL_ROLES.length);
});

test("portal area slugs are unique and every icon exists", () => {
  assert.equal(new Set(PORTAL_AREAS.map((area) => area.slug)).size, PORTAL_AREAS.length);
  for (const area of PORTAL_AREAS) assert.ok(area.icon in ICON_PATHS, area.icon);
});

test("area lookups and access follow the registry", () => {
  assert.equal(getPortalArea("docente")?.role, "teacher");
  assert.equal(getPortalArea("inexistente"), null);
  assert.equal(getPortalAreaByRole("guardian").slug, "responsavel");
  assert.equal(getAccessibleAreas("school_admin").length, PORTAL_AREAS.length);
  assert.deepEqual(getAccessibleAreas("finance").map((area) => area.slug), ["financeiro"]);
  assert.equal(portalAreaHref("pincelmagico", "aluno"), "/pincelmagico/portal/aluno");
});

test("status tones classify specific states before generic ones", () => {
  assert.equal(getStatusTone("Inativa"), "danger");
  assert.equal(getStatusTone("Ativa"), "success");
  assert.equal(getStatusTone("Falta justificada"), "info");
  assert.equal(getStatusTone("Falta"), "danger");
  assert.equal(getStatusTone("Em aberto"), "warning");
  assert.equal(getStatusTone("Matrícula confirmada"), "success");
  assert.equal(getStatusTone("Algo novo"), "neutral");
});

test("school registry reads identity from the school profile", () => {
  const school = getSchoolBySlug(SCHOOL_PROFILE.slug);
  assert.equal(school?.name, SCHOOL_PROFILE.name);
  assert.equal(school?.description, SCHOOL_PROFILE.description);
  assert.ok(SCHOOL_MAPS_URL.startsWith("https://www.google.com/maps/search/"));
  assert.equal(SCHOOL_PROFILE.address.street, "Rua Antonino Casaes, 270");
  assert.equal(SCHOOL_PROFILE.address.district, "Chapada do Rio Vermelho");
  assert.equal(SCHOOL_PROFILE.address.postalCode, "41927-225");
  assert.equal(SCHOOL_PROFILE.map.placeId, "ChIJz6h3QFYbFgcRkMXnCQg4P-0");
  assert.ok(SCHOOL_MAPS_URL.includes("query_place_id=" + SCHOOL_PROFILE.map.placeId));
  assert.ok(SCHOOL_MAPS_EMBED_URL.includes(encodeURIComponent("place_id:" + SCHOOL_PROFILE.map.placeId)));
  assert.ok(SCHOOL_WAZE_URL.includes(SCHOOL_PROFILE.map.placeId));
  assert.match(
    readFileSync(new URL("../src/app/[school]/school-home.tsx", import.meta.url), "utf8"),
    /postalCode: SCHOOL_PROFILE\.address\.postalCode/,
  );
  const home = readFileSync(new URL("../src/app/[school]/school-home.tsx", import.meta.url), "utf8");
  assert.match(home, /SCHOOL_MAPS_EMBED_URL/);
  assert.match(home, /<iframe/);
  assert.match(home, /hasMap: SCHOOL_MAPS_URL/);
});

test("display formatting converts ISO dates and keeps other text", async () => {
  const { formatDateBR, formatCurrencyBR } = await import("../src/lib/format.ts");
  assert.equal(formatDateBR("2026-10-20"), "20/10/2026");
  assert.equal(formatDateBR("2026-11"), "11/2026");
  assert.equal(formatDateBR("Hoje"), "Hoje");
  assert.equal(formatDateBR(""), "—");
  assert.match(formatCurrencyBR(480), /R\$\s?480,00/);
});
