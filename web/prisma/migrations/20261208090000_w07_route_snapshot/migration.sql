-- Preserve every existing mission and add the route strategy and saved route results.
ALTER TABLE "Mission" ADD COLUMN "routeStrategy" TEXT NOT NULL DEFAULT 'priority';
ALTER TABLE "Mission" ADD COLUMN "routePlanJson" TEXT;
