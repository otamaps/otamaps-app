import { FillExtrusionLayer } from "@rnmapbox/maps";
import { useMemo } from "react";

import { ShapeSource } from "@/components/map/MapSource";
import { grown } from "@/components/map/PiazzaLayers";
import { useTheme } from "@/components/ui";
import { furnitureColours } from "@/lib/floorColourCore";
import { floorFurniture } from "@/lib/floorFurnitureCore";
import { liftHallParts } from "@/lib/liftHallCore";
import { lightParts } from "@/lib/lightMapCore";
import { useMapSettings } from "@/lib/mapSettings";

/**
 * The lifts, the main staircase and the drawn furniture of the floor that lies
 * on the ground, which is one until its model is ready. The map
 * cannot draw below the ground, so a stairwell shows only in the model.
 */
export function FurnitureLayers({ floor }: { floor: number | null }) {
  const { map: palette } = useTheme();
  const isLight = useMapSettings()?.isLight;
  const shape = useMemo(() => {
    const all = floor === null ? [] : [...floorFurniture(floor), ...liftHallParts(floor)];
    const parts = isLight ? lightParts(all) : all;
    return {
      type: "FeatureCollection",
      features: parts
        .filter(({ base, top }) => base >= 0 && top > base)
        .map(({ kind, ring, base, top }) => ({
          type: "Feature",
          geometry: { type: "Polygon", coordinates: [ring] },
          properties: { kind, base, height: top },
        })),
    } as GeoJSON.FeatureCollection;
  }, [floor, isLight]);
  const colour = useMemo(
    () =>
      [
        "match",
        ["get", "kind"],
        ...Object.entries(furnitureColours(palette, floor ?? 1)).flat(),
        palette.furniture,
      ] as any,
    [palette, floor],
  );

  return (
    // Unsimplified, like Piazza's: the edge of a step is thinner than what the map rounds off.
    <ShapeSource id="floorFurnitureSource" shape={shape} tolerance={0.01}>
      <FillExtrusionLayer
        id="floor-furniture"
        minZoomLevel={15.5}
        maxZoomLevel={24}
        style={{
          fillExtrusionColor: colour,
          fillExtrusionBase: grown("base"),
          fillExtrusionHeight: grown("height"),
          fillExtrusionVerticalGradient: false,
        }}
      />
    </ShapeSource>
  );
}
