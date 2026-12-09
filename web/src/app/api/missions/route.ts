import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validateMissionPayload } from "@/lib/mission-payload";

// GET /api/missions: List saved missions, newest update first.
export async function GET() {
  try {
    const missions = await prisma.mission.findMany({
      select: { id: true, name: true, createdAt: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    });
    return NextResponse.json({ missions });
  } catch (error) {
    console.error("Failed to list missions:", error);
    return NextResponse.json({ error: "Could not load missions." }, { status: 500 });
  }
}

// POST /api/missions: Create a mission with a persistent route snapshot.
export async function POST(request: Request) {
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
    const mission = await prisma.mission.create({
      data: {
        name: input.name,
        floodGeoJson: JSON.stringify(input.flood),
        inspectionSitesJson: JSON.stringify(input.sites),
        flightSettingsJson: JSON.stringify(input.flightSettings),
        routeStrategy: input.routeStrategy,
        routePlanJson: JSON.stringify(input.routePlan),
      },
      select: { id: true, name: true, createdAt: true, updatedAt: true },
    });
    return NextResponse.json({ mission }, { status: 201 });
  } catch (error) {
    console.error("Failed to create mission:", error);
    return NextResponse.json({ error: "Could not save mission." }, { status: 500 });
  }
}
