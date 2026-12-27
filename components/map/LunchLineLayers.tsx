import { FillExtrusionLayer } from "@rnmapbox/maps";
import { useMemo } from "react";

import { ShapeSource } from "@/components/map/MapSource";
import { grown } from "@/components/map/PiazzaLayers";
import { useTheme } from "@/components/ui";
import { lunchLine, peopleColours } from "@/lib/lunchLineCore";
import type { LngLat } from "@/lib/mapShapeCore";
import { useMapSettings } from "@/lib/mapSettings";

/** Like the chairs, they are specks from further away. */
const PEOPLE_FROM_ZOOM = 17;

/**
 * The people in line at Ruokalinjasto, more of them the longer the queue is.
 * It has no `onPress`, so a tap goes through to the area under them.
 */
export function LunchLineLayers({
  outline,
  level,
}: {
  outline: LngLat[] | undefined;
  /** `null` while there is no line to show. */
  level: number | null;
}) {
  const { map: palette } = useTheme();
  const isLight = useMapSettings()?.isLight;
  const shape = useMemo(
    () =>
      ({
        type: "FeatureCollection",
        features: lunchLine(outline, level, isLight),
      }) as GeoJSON.FeatureCollection,
    [outline, level, isLight],
  );
  const colour = useMemo(
    () =>
      [
        "match",
        ["get", "kind"],
        ...Object.entries(peopleColours(palette.people)).flat(),
        palette.people.trousers,
      ] as any,
    [palette],
  );

  return (
    // Unsimplified, like the chairs: a head is smaller than what the map rounds off.
    <ShapeSource id="lunchLineSource" shape={shape} tolerance={0.01} maxZoomLevel={20}>
      <FillExtrusionLayer
        id="lunch-line"
        minZoomLevel={PEOPLE_FROM_ZOOM}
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
