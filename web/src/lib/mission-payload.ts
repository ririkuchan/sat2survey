import { parseFloodGeoJSON, type FloodFeatureCollection, type InspectionSite } from "./scenario.ts";
import { rankInspectionSites } from "./prioritization.ts";
import { compareRouteStrategies, type RouteStrategy } from "./route-strategies.ts";
import type { FlightSettings, RoutePlan } from "./route.ts";

export type ValidatedMission = {
  name: string;
  flood: FloodFeatureCollection;
  sites: InspectionSite[];
  flightSettings: FlightSettings;
  routeStrategy: RouteStrategy;
  routePlan: RoutePlan;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCoordinate(value: unknown, limit: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= limit;
}

/**
 * Validate inputs and compute the route on the server. Never trust client-supplied
 * route metrics or a client-supplied waypoint order for persistent records.
 */
export function validateMissionPayload(value: unknown): ValidatedMission {
  if (!isRecord(value)) throw new Error("Invalid mission data.");
  const { name, flood: rawFlood, sites: rawSites, flightSettings: rawSettings, routeStrategy: rawStrategy } = value;

  if (typeof name !== "string" || !name.trim() || name.trim().length > 100) {
    throw new Error("Mission name must be 1–100 characters.");
  }

  let flood: FloodFeatureCollection;
  try {
    flood = parseFloodGeoJSON(JSON.stringify(rawFlood));
  } catch {
    throw new Error("Invalid flood GeoJSON.");
  }

  if (!Array.isArray(rawSites) || rawSites.length < 1 || rawSites.length > 1000) {
    throw new Error("A mission needs 1–1000 inspection sites.");
  }
  const seen = new Set<string>();
  const sites: InspectionSite[] = [];
  for (const site of rawSites) {
    if (!isRecord(site) || typeof site.id !== "string" || !site.id.trim() || seen.has(site.id) ||
        typeof site.name !== "string" || !site.name.trim() ||
        !isCoordinate(site.latitude, 90) || !isCoordinate(site.longitude, 180) ||
        typeof site.importance !== "number" || !Number.isInteger(site.importance) ||
        site.importance < 1 || site.importance > 5) {
      throw new Error("Invalid inspection-site data.");
    }
    seen.add(site.id);
    sites.push({
      id: site.id,
      name: site.name,
      latitude: site.latitude,
      longitude: site.longitude,
      importance: site.importance,
    });
  }

  if (!isRecord(rawSettings) || !isRecord(rawSettings.base) ||
      !isCoordinate(rawSettings.base.latitude, 90) ||
      !isCoordinate(rawSettings.base.longitude, 180) ||
      typeof rawSettings.speedKmH !== "number" || !Number.isFinite(rawSettings.speedKmH) || rawSettings.speedKmH <= 0 ||
      typeof rawSettings.maxFlightMinutes !== "number" || !Number.isFinite(rawSettings.maxFlightMinutes) || rawSettings.maxFlightMinutes <= 0 ||
      typeof rawSettings.inspectionMinutes !== "number" || !Number.isFinite(rawSettings.inspectionMinutes) || rawSettings.inspectionMinutes < 0) {
    throw new Error("Invalid flight settings.");
  }

  if (rawStrategy !== undefined && rawStrategy !== "priority" && rawStrategy !== "nearest") {
    throw new Error("Invalid route strategy.");
  }
  const routeStrategy: RouteStrategy = rawStrategy === "nearest" ? "nearest" : "priority";
  const flightSettings: FlightSettings = {
    base: { latitude: rawSettings.base.latitude, longitude: rawSettings.base.longitude },
    speedKmH: rawSettings.speedKmH,
    maxFlightMinutes: rawSettings.maxFlightMinutes,
    inspectionMinutes: rawSettings.inspectionMinutes,
  };

  const rankedSites = rankInspectionSites(flood, sites);
  const routePlan = compareRouteStrategies(rankedSites, flightSettings)[routeStrategy];
  return { name: name.trim(), flood, sites, flightSettings, routeStrategy, routePlan };
}
