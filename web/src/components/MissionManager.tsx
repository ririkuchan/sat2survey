"use client";

import { useEffect, useState } from "react";
import type { FloodFeatureCollection, InspectionSite } from "@/lib/scenario";
import type { FlightSettings, RoutePlan } from "@/lib/route";
import type { RouteStrategy } from "@/lib/route-strategies";

type MissionSummary = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
};

export type SavedMission = {
  id: string;
  name: string;
  flood: FloodFeatureCollection;
  sites: InspectionSite[];
  flightSettings: FlightSettings;
  routeStrategy: RouteStrategy;
  routePlan: RoutePlan | null;
};

type Props = {
  flood: FloodFeatureCollection | null;
  sites: InspectionSite[];
  flightSettings: FlightSettings;
  routeStrategy: RouteStrategy;
  onLoad: (mission: SavedMission) => void;
};

async function fetchMissionList(): Promise<MissionSummary[]> {
  const response = await fetch("/api/missions", { cache: "no-store" });
  const data = (await response.json()) as { missions?: MissionSummary[]; error?: string };
  if (!response.ok || !Array.isArray(data.missions)) {
    throw new Error(data.error ?? "Could not load mission list.");
  }
  return data.missions;
}

export default function MissionManager({
  flood,
  sites,
  flightSettings,
  routeStrategy,
  onLoad,
}: Props) {
  const [missionName, setMissionName] = useState("Tokyo Flood Assessment");
  const [missions, setMissions] = useState<MissionSummary[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loadedId, setLoadedId] = useState("");
  const [savedRoute, setSavedRoute] = useState<RoutePlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void fetchMissionList()
      .then((items) => { if (active) setMissions(items); })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load missions.");
      });
    return () => { active = false; };
  }, []);

  function currentPayload() {
    return {
      name: missionName.trim(),
      flood,
      sites,
      flightSettings,
      routeStrategy,
    };
  }

  function canSave(): boolean {
    return !busy && !!flood && sites.length > 0 && !!missionName.trim();
  }

  // Save As New always creates a separate mission record.
  async function saveMission() {
    if (!canSave()) {
      setError("Upload valid flood data and sites, then enter a mission name.");
      return;
    }
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/missions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(currentPayload()),
      });
      const data = (await response.json()) as { mission?: { id: string }; error?: string };
      if (!response.ok || !data.mission) throw new Error(data.error ?? "Could not save mission.");
      const items = await fetchMissionList();
      setMissions(items);
      setSelectedId(data.mission.id);
      setLoadedId(data.mission.id);
      setSavedRoute(null);
      setMessage("Mission saved with route results. You can edit and update this record.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save mission.");
    } finally {
      setBusy(false);
    }
  }

  // Update overwrites the currently loaded/saved mission WITHOUT creating a duplicate.
  async function updateMission() {
    if (!loadedId || loadedId !== selectedId) {
      setError("Load a saved mission before updating it.");
      return;
    }
    if (!canSave()) {
      setError("A mission requires valid flood data, sites, and a name.");
      return;
    }
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/missions/${encodeURIComponent(loadedId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(currentPayload()),
      });
      const data = (await response.json()) as {
        mission?: { id: string; routePlan: RoutePlan };
        error?: string;
      };
      if (!response.ok || !data.mission) throw new Error(data.error ?? "Could not update mission.");
      setMissions(await fetchMissionList());
      setSavedRoute(data.mission.routePlan);
      setMessage("Saved mission updated in SQLite (same ID). Route snapshot refreshed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update mission.");
    } finally {
      setBusy(false);
    }
  }

  async function loadMission() {
    if (!selectedId) {
      setError("Select a saved mission first.");
      return;
    }
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/missions/${encodeURIComponent(selectedId)}`, {
        cache: "no-store",
      });
      const data = (await response.json()) as { mission?: SavedMission; error?: string };
      if (!response.ok || !data.mission) throw new Error(data.error ?? "Could not load mission.");
      onLoad(data.mission);
      setMissionName(data.mission.name);
      setLoadedId(data.mission.id);
      setSavedRoute(data.mission.routePlan);
      setMessage(`Loaded: ${data.mission.name}. Change a setting, then click Update Loaded Mission.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load mission.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteMission() {
    if (!selectedId) {
      setError("Select a saved mission first.");
      return;
    }
    const selected = missions.find((mission) => mission.id === selectedId);
    if (!window.confirm(`Delete "${selected?.name ?? selectedId}" from SQLite?`)) return;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/missions/${encodeURIComponent(selectedId)}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        throw new Error(data.error ?? "Could not delete mission.");
      }
      setMissions(await fetchMissionList());
      if (selectedId === loadedId) {
        setLoadedId("");
        setSavedRoute(null);
      }
      setSelectedId("");
      setMessage("Saved mission deleted. Current workspace data remains open.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete mission.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">
      <div className="flex items-center justify-between gap-4">
        <h3 className="text-lg font-semibold">Mission Manager</h3>
        <span className="text-xs text-slate-400">R4 / SQLite Persistence</span>
      </div>
      <p className="mt-2 text-sm text-slate-400">
        Save flood data, sites, flight settings, route strategy, visit order,
        and estimated route results. Load, edit, update, or delete saved missions.
      </p>

      <label className="mt-6 block text-sm text-slate-300">
        Mission Name
        <input
          type="text"
          maxLength={100}
          value={missionName}
          onChange={(event) => setMissionName(event.target.value)}
          placeholder="Enter a mission name"
          className="mt-2 w-full rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-white"
        />
      </label>

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => void saveMission()}
          disabled={!canSave()}
          className="rounded-md bg-sky-700 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? "Processing..." : "Save as New Mission"}
        </button>
        <button
          type="button"
          onClick={() => void updateMission()}
          disabled={!canSave() || !loadedId || loadedId !== selectedId}
          className="rounded-md bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          Update Loaded Mission
        </button>
      </div>

      <div className="mt-6 border-t border-slate-700 pt-5">
        <h4 className="font-semibold">Saved Missions</h4>
        <p className="mt-2 text-xs text-slate-400">{missions.length} mission(s) in local SQLite</p>
        <select
          aria-label="Choose saved mission"
          value={selectedId}
          onChange={(event) => {
            setSelectedId(event.target.value);
            setLoadedId("");
            setSavedRoute(null);
            setMessage("");
          }}
          disabled={busy || missions.length === 0}
          className="mt-3 w-full rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white disabled:opacity-50"
        >
          <option value="">Select a saved mission</option>
          {missions.map((mission) => (
            <option key={mission.id} value={mission.id}>{mission.name}</option>
          ))}
        </select>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void loadMission()}
            disabled={busy || !selectedId}
            className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            Load Mission
          </button>
          <button
            type="button"
            onClick={() => void deleteMission()}
            disabled={busy || !selectedId}
            className="rounded-md border border-red-700 px-4 py-2 text-sm font-semibold text-red-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Delete Mission
          </button>
        </div>
      </div>

      {savedRoute && (
        <p className="mt-4 rounded-md border border-slate-700 bg-slate-800 p-3 text-xs text-slate-300">
          Saved route snapshot: {savedRoute.selectedSites.length} selected site(s),
          {" "}{savedRoute.totalDistanceKm.toFixed(2)} km,
          {" "}{savedRoute.totalMinutes.toFixed(1)} min.
        </p>
      )}
      {message && <p role="status" className="mt-5 rounded-md border border-emerald-800 bg-emerald-950 p-3 text-sm text-emerald-300">{message}</p>}
      {error && <p role="alert" className="mt-5 rounded-md border border-red-800 bg-red-950 p-3 text-sm text-red-300">{error}</p>}
      <p className="mt-5 text-xs text-slate-500">
        Save as New creates another record. Update Loaded Mission edits the selected
        record in place. Older missions remain readable and can be updated to include a route snapshot.
      </p>
    </div>
  );
}
