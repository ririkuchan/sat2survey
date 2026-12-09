import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validateMissionPayload } from "@/lib/mission-payload";

type MissionRouteContext = { params: Promise<{ id: string }> };

// GET /api/missions/:id — includes the actual saved route order and results.
export async function GET(_request: Request, { params }: MissionRouteContext) {
  const { id } = await params;
  if (!id) return NextResponse.json({ error: "Mission ID is required." }, { status: 400 });
  try {
    const saved = await prisma.mission.findUnique({ where: { id } });
    if (!saved) return NextResponse.json({ error: "Mission not found." }, { status: 404 });
    return NextResponse.json({
      mission: {
        id: saved.id,
        name: saved.name,
        flood: JSON.parse(saved.floodGeoJson),
        sites: JSON.parse(saved.inspectionSitesJson),
        flightSettings: JSON.parse(saved.flightSettingsJson),
        routeStrategy: saved.routeStrategy === "nearest" ? "nearest" : "priority",
        // Legacy records made before W07 did not have a route snapshot.
        routePlan: saved.routePlanJson ? JSON.parse(saved.routePlanJson) : null,
        createdAt: saved.createdAt,
        updatedAt: saved.updatedAt,
      },
    });
  } catch (error) {
    console.error("Failed to retrieve mission:", error);
    return NextResponse.json({ error: "Could not retrieve mission." }, { status: 500 });
  }
}

// PUT /api/missions/:id — update the same record, including recomputed route results.
export async function PUT(request: Request, { params }: MissionRouteContext) {
  const { id } = await params;
  if (!id) return NextResponse.json({ error: "Mission ID is required." }, { status: 400 });
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  let input: ReturnType<typeof validateMissionPayload>;
  try {
    input = validateMissionPayload(raw);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid mission data." },
      { status: 400 }
    );
  }
  try {
    const result = await prisma.mission.updateMany({
      where: { id },
      data: {
        name: input.name,
        floodGeoJson: JSON.stringify(input.flood),
        inspectionSitesJson: JSON.stringify(input.sites),
        flightSettingsJson: JSON.stringify(input.flightSettings),
        routeStrategy: input.routeStrategy,
        routePlanJson: JSON.stringify(input.routePlan),
      },
    });
    if (!result.count) return NextResponse.json({ error: "Mission not found." }, { status: 404 });
    const saved = await prisma.mission.findUnique({ where: { id } });
    return NextResponse.json({
      mission: { id, name: input.name, updatedAt: saved?.updatedAt, routePlan: input.routePlan },
    });
  } catch (error) {
    console.error("Failed to update mission:", error);
    return NextResponse.json({ error: "Could not update mission." }, { status: 500 });
  }
}

// DELETE /api/missions/:id
export async function DELETE(_request: Request, { params }: MissionRouteContext) {
  const { id } = await params;
  if (!id) return NextResponse.json({ error: "Mission ID is required." }, { status: 400 });
  try {
    const result = await prisma.mission.deleteMany({ where: { id } });
    if (!result.count) return NextResponse.json({ error: "Mission not found." }, { status: 404 });
    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    console.error("Failed to delete mission:", error);
    return NextResponse.json({ error: "Could not delete mission." }, { status: 500 });
  }
}
