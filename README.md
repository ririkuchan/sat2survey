# Sat2Survey

**Satellite-informed disaster assessment planning — from flood maps to inspection routes.**

![Status](https://img.shields.io/badge/status-research%20prototype-2563eb)
![Next.js](https://img.shields.io/badge/Next.js-16-111827)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6)
![Tests](https://img.shields.io/badge/tests-unit%20%2B%20API-informational)

Sat2Survey is a web-based UAS (drone) survey-planning prototype built for the **BYU–Idaho CSE 499 Senior Project**. It combines historical flood polygons with inspection-site data to help answer a practical question:

> **When a disaster affects more sites than a drone can inspect in one flight, which sites should be visited first?**

The application ranks sites, plans time-constrained inspection routes, compares two routing strategies, and lets users save and export mission plans.

**Project status:** Core functionality (R1–R4) and two enhancements (E1–E2) are implemented and locally tested. This is a research prototype, **not** an operational flight-control system.

---

## What it does

| Feature | Description |
| :--- | :--- |
| **R1 · Data import & map** | Validate flood GeoJSON (`Polygon` / `MultiPolygon`) and inspection-site CSV files; display flood areas and sites on an interactive Leaflet map. |
| **R2 · Site prioritization** | Rank sites using importance (1–5) plus a 5-point bonus for locations inside a flood polygon. Recalculate priorities when importance changes. |
| **R3 · Route planning** | Estimate straight-line distances, travel and inspection times, selected/skipped sites, and the return trip under a flight-time limit. |
| **R4 · Mission persistence** | Save, load, update, and delete missions in SQLite with Prisma. Persist chosen route strategy, visit order, selected sites, and estimated results. |
| **E1 · Strategy comparison** | Compare **Priority-Based** and **Nearest Neighbor** routes using the same flight settings, with metrics and an interactive route map. |
| **E2 · Waypoint CSV export** | Download the active route with BASE departure, selected inspection stops in visit order, and BASE return. |

### Planning workflow

```mermaid
flowchart LR
    A[Historical flood GeoJSON] --> C[Validate & map]
    B[Inspection-site CSV] --> C
    C --> D[Score & rank sites]
    D --> E[Compare routing strategies]
    E --> F[Inspect route on map]
    F --> G[Export waypoint CSV]
    F --> H[Save or update mission in SQLite]
```

### Two routing strategies

| | Priority-Based | Nearest Neighbor |
| :--- | :--- | :--- |
| **Next stop** | Highest-ranked feasible site | Closest feasible unvisited site |
| **Primary emphasis** | Important inspection locations | Shorter local travel legs |
| **Constraints** | Mission time + return to BASE | Mission time + return to BASE |
| **Comparison metrics** | Selected sites, priority total, distance, time | Selected sites, priority total, distance, time |

Both methods use greedy heuristics. **Neither guarantees a globally optimal route**, and the one with the shortest overall distance need not visit the most sites. Switching strategies updates the map, flight-plan display, and CSV export together.

---

## Run locally

**Requirements:** Node.js and npm. Development has been tested with Node.js 24.

From the repository root:

```bash
cd web
npm ci
```

Create a file named **`web/.env`** (inside the `web` folder) with:

```dotenv
DATABASE_URL="file:./dev.db"
```

Generate the Prisma client and apply the included SQLite migration:

```bash
npx prisma generate --config prisma7.config.ts
npx prisma migrate deploy --config prisma7.config.ts
```

Start the development server:

```bash
npm run dev
```

Open **http://localhost:3000**. Run these commands from the `web/` directory; the application expects the SQLite database at `web/dev.db`.

> **Local-only files:** `.env`, `dev.db`, and the generated Prisma client are excluded from Git. Each new clone must set them up locally.

## Input data

### Flood GeoJSON

Upload a nonempty GeoJSON `FeatureCollection` containing `Polygon` or `MultiPolygon` geometries. Coordinates follow GeoJSON order: **longitude, latitude**. Polygon rings must be closed.

<details>
<summary>Example flood polygon (synthetic data)</summary>

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": {},
      "geometry": {
        "type": "Polygon",
        "coordinates": [[
          [139.70, 35.66],
          [139.72, 35.66],
          [139.72, 35.68],
          [139.70, 35.68],
          [139.70, 35.66]
        ]]
      }
    }
  ]
}
```

</details>

### Inspection-site CSV

Required columns: `id,name,latitude,longitude,importance`. IDs must be unique; importance must be an integer from **1 to 5**.

```csv
id,name,latitude,longitude,importance
CLINIC-A,Clinic A,35.665,139.700,5
SCHOOL-B,School B,35.681,139.719,3
DEPOT-C,Depot C,35.658,139.688,4
```

These examples are **synthetic**. The repository also provides reproducible synthetic sample files under `web/public/demo/sample-flood.geojson` and `web/public/demo/sample-inspection-sites.csv`. They are not Copernicus flood data.

## Using Sat2Survey

1. Upload flood GeoJSON and inspection-site CSV files.
2. Review the map and priority ranking; adjust site importance if needed.
3. Enter BASE coordinates, flight speed, maximum mission time, and inspection time per site.
4. Compare **Priority-Based** and **Nearest Neighbor** results, then choose an active strategy.
5. Inspect the proposed route, selected/skipped sites, and estimated mission time.
6. Download the route as a waypoint CSV, or save the mission to local SQLite. Refresh, load the mission, change settings or importance, and update the same record if needed.

**Persistence detail:** Newly saved and updated missions include the flood, inspection sites, flight settings, active strategy, selected-site order and estimated route results. Choose **Save as New Mission** to create a record, or **Update Loaded Mission** to edit the selected record in place. Existing pre-W07 missions remain readable but may not contain a stored route snapshot until updated.

### Waypoint export format

```csv
sequence,name,latitude,longitude,action
0,BASE,35.67,139.71,TAKEOFF
1,Clinic A,35.665,139.7,INSPECT
2,BASE,35.67,139.71,RETURN
```

Only selected stops appear in the export. This is a Sat2Survey-specific waypoint list, **not** a QGroundControl `.plan` file or a PX4 mission upload format.

---

## Tests and checks

From the `web/` directory:

```bash
node --test
npx tsc --noEmit
npm run lint
npm run build
```

At the W06 E1 checkpoint, **26 unit tests passed**, alongside successful TypeScript, ESLint, and production-build checks. The W07 work adds four new unit tests for persistent route snapshots; run the commands above again before final submission.

The API integration suite runs separately because it sends HTTP requests to a local server and temporarily writes to SQLite:

```bash
# Terminal 1 (from web/)
npm run dev
```

```bash
# Terminal 2 (from web/)
node --test src/lib/mission-api.integration.ts
node --test src/lib/mission-update.integration.ts
```

The original **11 integration tests** cover mission save/list/load/delete, invalid requests, missing IDs, and cleanup; three W07 tests cover saved route snapshots, updating the same mission record, and invalid/missing PUT requests. Use only your own local development server for these tests.

## Tech stack

| Layer | Technology |
| :--- | :--- |
| Application | Next.js 16, React 19, TypeScript, Tailwind CSS |
| Mapping | Leaflet, OpenStreetMap tiles |
| Geospatial checks | Turf.js |
| Persistence | SQLite, Prisma 7, better-sqlite3 adapter |
| Validation & testing | Node.js test runner, TypeScript, ESLint |

## Scope and limitations

- **Planning only:** No drone control, autonomous flight, or operational emergency-decision support.
- **Simplified route estimates:** Straight-line distance, constant speed, and fixed inspection time; no terrain, obstacles, weather, wind, airspace, or battery reserves.
- **Heuristics rather than optimization:** Priority-Based and Nearest Neighbor do not guarantee optimal routes.
- **Local storage:** Single-user SQLite storage; no user accounts, shared database, or cloud sync.
- **Data supplied by users:** No live satellite feed or automatic disaster-data retrieval.
- **CSV is not a flight mission:** The output cannot be uploaded directly to QGroundControl or PX4 as a ready-to-fly mission.

## Data sources and attribution

Sat2Survey was designed with historical emergency mapping data, including the [Copernicus Emergency Management Service](https://rapidmapping.emergency.copernicus.eu/), in mind. Demonstrations should identify the actual data source and license for any third-party dataset used.

[NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/) is a possible future data source and is **not integrated** in the current application.

Map tiles: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

---

**BYU–Idaho · CSE 499 Senior Project**  
**Developer:** Ririku Shirakawa (solo project)  
**Repository:** [ririkuchan/sat2survey](https://github.com/ririkuchan/sat2survey)
