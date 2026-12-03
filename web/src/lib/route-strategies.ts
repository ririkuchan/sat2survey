
import {
  haversineKm,
  planFlightRoute,
  type Coordinate,
  type FlightSettings,
  type RouteLeg,
  type RoutePlan,
} from "./route.ts";

import type { RankedSite } from "./prioritization";

export type RouteStrategy = "priority" | "nearest";

/**
 * Nearest-neighbor route planning.
 *
 * At each step, choose the closest unvisited site
 * that still allows the UAS to return to base
 * within the mission time limit.
 */
export function planNearestNeighborRoute(
  sites: RankedSite[],
  settings: FlightSettings
): RoutePlan {
  // Reuse the existing validation of flight settings.
  planFlightRoute([], settings);

  const remainingSites = [...sites];
  const selectedSites: RankedSite[] = [];
  const legs: RouteLeg[] = [];

  let currentPosition: Coordinate = settings.base;
  let currentId = "BASE";
  let totalDistanceKm = 0;

  while (remainingSites.length > 0) {
    const feasibleCandidates = remainingSites
      .map((site) => {
        const distanceKm = haversineKm(
          currentPosition,
          site
        );

        const distanceBackKm = haversineKm(
          site,
          settings.base
        );

        const projectedDistanceKm =
          totalDistanceKm +
          distanceKm +
          distanceBackKm;

        const projectedTravelMinutes =
          (projectedDistanceKm / settings.speedKmH) * 60;

        const projectedInspectionMinutes =
          (selectedSites.length + 1) *
          settings.inspectionMinutes;

        const projectedTotalMinutes =
          projectedTravelMinutes +
          projectedInspectionMinutes;

        return {
          site,
          distanceKm,
          feasible:
            Number.isFinite(projectedTotalMinutes) &&
            projectedTotalMinutes <=
              settings.maxFlightMinutes,
        };
      })
      .filter((candidate) => candidate.feasible)
      .sort(
        (a, b) =>
          a.distanceKm - b.distanceKm ||
          a.site.rank - b.site.rank ||
          a.site.id.localeCompare(b.site.id)
      );

    const next = feasibleCandidates[0];

    // No remaining site can be visited and returned
    // from within the time limit.
    if (!next) break;

    selectedSites.push(next.site);

    legs.push({
      from: currentId,
      to: next.site.id,
      distanceKm: next.distanceKm,
    });

    totalDistanceKm += next.distanceKm;
    currentPosition = next.site;
    currentId = next.site.id;

    const index = remainingSites.indexOf(next.site);
    remainingSites.splice(index, 1);
  }

  // Include the return flight to base.
  if (selectedSites.length > 0) {
    const returnDistanceKm = haversineKm(
      currentPosition,
      settings.base
    );

    legs.push({
      from: currentId,
      to: "BASE",
      distanceKm: returnDistanceKm,
    });

    totalDistanceKm += returnDistanceKm;
  }

  const travelMinutes =
    (totalDistanceKm / settings.speedKmH) * 60;

  const inspectionMinutes =
    selectedSites.length * settings.inspectionMinutes;

  const totalMinutes =
    travelMinutes + inspectionMinutes;

  return {
    selectedSites,
    skippedSites: remainingSites.sort(
      (a, b) =>
        a.rank - b.rank ||
        a.id.localeCompare(b.id)
    ),
    legs,
    totalDistanceKm,
    travelMinutes,
    inspectionMinutes,
    totalMinutes,
    remainingMinutes: Math.max(
      0,
      settings.maxFlightMinutes - totalMinutes
    ),
  };
}

/**
 * Produce both route plans using the same data
 * and the same flight settings.
 */
export function compareRouteStrategies(
  sites: RankedSite[],
  settings: FlightSettings
): {
  priority: RoutePlan;
  nearest: RoutePlan;
} {
  return {
    priority: planFlightRoute(sites, settings),
    nearest: planNearestNeighborRoute(sites, settings),
  };
}
