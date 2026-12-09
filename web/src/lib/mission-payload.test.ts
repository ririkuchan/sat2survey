import test from "node:test";
import assert from "node:assert/strict";
import { validateMissionPayload } from "./mission-payload.ts";

const sample = () => ({
  name: "Demo Mission",
  flood: {
    type: "FeatureCollection",
    features: [{
      type: "Feature",
      properties: {},
      geometry: {
        type: "Polygon",
        coordinates: [[[139.69, 35.65], [139.73, 35.65], [139.73, 35.69], [139.69, 35.69], [139.69, 35.65]]],
      },
    }],
  },
  sites: [
    { id: "A", name: "Clinic", latitude: 35.665, longitude: 139.70, importance: 5 },
    { id: "B", name: "School", latitude: 35.678, longitude: 139.72, importance: 3 },
  ],
  flightSettings: {
    base: { latitude: 35.67, longitude: 139.71 },
    speedKmH: 36,
    maxFlightMinutes: 30,
    inspectionMinutes: 2,
  },
  routeStrategy: "nearest",
});

test("computes a server-side snapshot with visit order and totals", () => {
  const result = validateMissionPayload(sample());
  assert.equal(result.routeStrategy, "nearest");
  assert.equal(result.routePlan.selectedSites.length, 2);
  assert.equal(result.routePlan.legs.at(-1)?.to, "BASE");
  assert.ok(result.routePlan.totalMinutes <= result.flightSettings.maxFlightMinutes);
  assert.ok(result.routePlan.totalDistanceKm > 0);
});

test("defaults legacy requests to priority route", () => {
  const { routeStrategy: _removed, ...legacy } = sample();
  void _removed;
  const result = validateMissionPayload(legacy);
  assert.equal(result.routeStrategy, "priority");
});

test("rejects unsupported route strategies", () => {
  assert.throws(() => validateMissionPayload({ ...sample(), routeStrategy: "unsafe" }), /Invalid route strategy/);
});

test("rejects invalid mission payloads before persistence", () => {
  const invalid = sample();
  invalid.sites[0].latitude = 93;
  assert.throws(() => validateMissionPayload(invalid), /Invalid inspection-site data/);
});
