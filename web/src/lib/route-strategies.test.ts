
import test from "node:test";
import assert from "node:assert/strict";

import {
  compareRouteStrategies,
  planNearestNeighborRoute,
} from "./route-strategies.ts";

import type { FlightSettings } from "./route.ts";
import type { RankedSite } from "./prioritization";

const settings: FlightSettings = {
  base: {
    latitude: 35,
    longitude: 139,
  },
  speedKmH: 36,
  maxFlightMinutes: 20,
  inspectionMinutes: 2,
};

const sites: RankedSite[] = [
  {
    id: "F",
    name: "Far Clinic",
    latitude: 35,
    longitude: 139.035,
    importance: 5,
    inFloodArea: true,
    priorityScore: 10,
    rank: 1,
  },
  {
    id: "N",
    name: "Nearby School",
    latitude: 35,
    longitude: 139.005,
    importance: 3,
    inFloodArea: true,
    priorityScore: 8,
    rank: 2,
  },
  {
    id: "M",
    name: "Middle Station",
    latitude: 35,
    longitude: 139.01,
    importance: 2,
    inFloodArea: true,
    priorityScore: 7,
    rank: 3,
  },
];

test("visits the nearest feasible site first", () => {
  const route = planNearestNeighborRoute(
    sites,
    settings
  );

  assert.deepEqual(
    route.selectedSites.map((site) => site.id),
    ["N", "M", "F"]
  );

  assert.equal(route.legs[0].from, "BASE");
  assert.equal(route.legs[0].to, "N");
  assert.equal(route.legs.at(-1)?.to, "BASE");
});

test("compares both strategies using the same settings", () => {
  const comparison = compareRouteStrategies(
    sites,
    settings
  );

  assert.deepEqual(
    comparison.priority.selectedSites.map(
      (site) => site.id
    ),
    ["F", "N", "M"]
  );

  assert.deepEqual(
    comparison.nearest.selectedSites.map(
      (site) => site.id
    ),
    ["N", "M", "F"]
  );

  assert.ok(
    comparison.nearest.totalDistanceKm <
      comparison.priority.totalDistanceKm
  );

  assert.ok(
    comparison.nearest.totalMinutes <=
      settings.maxFlightMinutes
  );
});

test("skips distant sites when the flight limit is tight", () => {
  const route = planNearestNeighborRoute(
    sites,
    {
      ...settings,
      maxFlightMinutes: 10,
    }
  );

  assert.deepEqual(
    route.selectedSites.map((site) => site.id),
    ["N", "M"]
  );

  assert.deepEqual(
    route.skippedSites.map((site) => site.id),
    ["F"]
  );

  assert.equal(route.legs.at(-1)?.to, "BASE");
  assert.ok(route.totalMinutes <= 10);
});

test("handles a mission with no feasible sites", () => {
  const route = planNearestNeighborRoute(
    sites,
    {
      ...settings,
      maxFlightMinutes: 2,
    }
  );

  assert.equal(route.selectedSites.length, 0);
  assert.equal(route.skippedSites.length, 3);
  assert.equal(route.legs.length, 0);
  assert.equal(route.totalMinutes, 0);
});

test("uses rank to break equal-distance ties", () => {
  const tiedSites: RankedSite[] = [
    {
      ...sites[1],
      id: "Z",
      rank: 3,
    },
    {
      ...sites[1],
      id: "A",
      rank: 1,
    },
  ];

  const route = planNearestNeighborRoute(
    tiedSites,
    settings
  );

  assert.deepEqual(
    route.selectedSites.map((site) => site.id),
    ["A", "Z"]
  );
});

test("rejects invalid settings without changing input sites", () => {
  const original = structuredClone(sites);

  assert.throws(
    () =>
      planNearestNeighborRoute(sites, {
        ...settings,
        speedKmH: 0,
      }),
    /Invalid flight settings/
  );

  planNearestNeighborRoute(sites, settings);

  assert.deepEqual(sites, original);
});
