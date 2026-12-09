import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const base = new URL(process.env.SAT2SURVEY_TEST_URL ?? "http://127.0.0.1:3000");
if (base.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(base.hostname)) {
  throw new Error("Integration tests must target a local HTTP server.");
}
const request = (path: string, init?: RequestInit) => fetch(new URL(path, base), init);
const json = (value: unknown, method = "POST"): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(value),
});
const payload = () => ({
  name: `W07 route snapshot test ${randomUUID()}`,
  flood: {
    type: "FeatureCollection",
    features: [{
      type: "Feature", properties: {},
      geometry: { type: "Polygon", coordinates: [[[139.69, 35.65], [139.73, 35.65], [139.73, 35.69], [139.69, 35.69], [139.69, 35.65]]] },
    }],
  },
  sites: [
    { id: "A", name: "Clinic", latitude: 35.665, longitude: 139.700, importance: 5 },
    { id: "B", name: "School", latitude: 35.678, longitude: 139.720, importance: 3 },
  ],
  flightSettings: {
    base: { latitude: 35.67, longitude: 139.71 },
    speedKmH: 36, maxFlightMinutes: 30, inspectionMinutes: 2,
  },
  routeStrategy: "nearest",
});

test("creates, persists, edits and deletes an actual route snapshot", async () => {
  let createdId = "";
  try {
    const original = payload();
    const post = await request("/api/missions", json(original));
    assert.equal(post.status, 201);
    const saved = await post.json() as { mission: { id: string } };
    createdId = saved.mission.id;

    const get = await request(`/api/missions/${encodeURIComponent(createdId)}`);
    assert.equal(get.status, 200);
    const loaded = await get.json() as { mission: { id: string; routeStrategy: string; routePlan: { selectedSites: Array<{ id: string }>; legs: Array<{ to: string }>; totalMinutes: number } } };
    assert.equal(loaded.mission.routeStrategy, "nearest");
    assert.ok(loaded.mission.routePlan.selectedSites.length > 0);
    assert.equal(loaded.mission.routePlan.legs.at(-1)?.to, "BASE");
    assert.ok(loaded.mission.routePlan.totalMinutes <= 30);

    const changed = {
      ...original,
      name: `${original.name} updated`,
      routeStrategy: "priority",
      sites: [{ ...original.sites[0], importance: 2 }, original.sites[1]],
      flightSettings: { ...original.flightSettings, maxFlightMinutes: 25 },
    };
    const put = await request(`/api/missions/${encodeURIComponent(createdId)}`, json(changed, "PUT"));
    assert.equal(put.status, 200);
    const after = await request(`/api/missions/${encodeURIComponent(createdId)}`);
    assert.equal(after.status, 200);
    const updated = await after.json() as { mission: { id: string; name: string; routeStrategy: string; sites: Array<{ importance: number }>; flightSettings: { maxFlightMinutes: number }; routePlan: { totalMinutes: number } } };
    assert.equal(updated.mission.id, createdId, "Update must preserve the record ID");
    assert.equal(updated.mission.name, changed.name);
    assert.equal(updated.mission.routeStrategy, "priority");
    assert.equal(updated.mission.sites[0].importance, 2);
    assert.equal(updated.mission.flightSettings.maxFlightMinutes, 25);
    assert.ok(updated.mission.routePlan.totalMinutes <= 25);

    const bad = await request(`/api/missions/${encodeURIComponent(createdId)}`, json({ ...changed, routeStrategy: "invalid" }, "PUT"));
    assert.equal(bad.status, 400);
    const reloaded = await request(`/api/missions/${encodeURIComponent(createdId)}`);
    assert.equal((await reloaded.json() as { mission: { name: string } }).mission.name, changed.name);
  } finally {
    if (createdId) {
      const deleted = await request(`/api/missions/${encodeURIComponent(createdId)}`, { method: "DELETE" });
      assert.equal(deleted.status, 200);
      assert.equal((await request(`/api/missions/${encodeURIComponent(createdId)}`)).status, 404);
    }
  }
});

test("returns 404 when updating a nonexistent mission", async () => {
  const res = await request(`/api/missions/missing-${randomUUID()}`, json(payload(), "PUT"));
  assert.equal(res.status, 404);
});

test("returns 400 for malformed PUT request JSON", async () => {
  const res = await request(`/api/missions/missing-${randomUUID()}`, {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: "{bad-json",
  });
  assert.equal(res.status, 400);
});
