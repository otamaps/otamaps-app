import { FillExtrusionLayer, ShapeSource } from "@rnmapbox/maps";
import { useMemo } from "react";

import { grown } from "@/components/map/PiazzaLayers";
import { useTheme } from "@/components/ui";
import { theatreColours } from "@/lib/floorColourCore";
import type { TheatreShape } from "@/lib/theatreCore";

/** The seats and the desk show only up close, as Piazza's do; the steps under them and the curtains from further away. */
const SEATS_FROM_ZOOM = 17;
const IS_LARGE = ["in", ["get", "kind"], ["literal", ["riser", "riserEdge", "curtain"]]] as any;

/** Otasali's rows of seats, its control desk and its curtains, while floor 1 is on the ground. */
export function TheatreLayers({ shapes }: { shapes: TheatreShape[] }) {
  const { map: palette } = useTheme();
  const shape = useMemo(
    () => ({ type: "FeatureCollection", features: shapes }) as GeoJSON.FeatureCollection,
    [shapes],
  );
  const colour = useMemo(
    () =>
      [
        "match",
        ["get", "kind"],
        ...Object.entries(theatreColours(palette)).flat(),
        palette.theatreDark,
      ] as any,
    [palette],
  );
  const style = {
    fillExtrusionColor: colour,
    fillExtrusionBase: grown("base"),
    fillExtrusionHeight: grown("height"),
    fillExtrusionVerticalGradient: false,
  };

  return (
    // Unsimplified, like Piazza's: a seat is smaller than what the map rounds off.
    <ShapeSource id="theatreSource" shape={shape} tolerance={0.01}>
      <FillExtrusionLayer
        id="theatre"
        filter={IS_LARGE}
        minZoomLevel={15.5}
        maxZoomLevel={24}
        style={style}
      />
      <FillExtrusionLayer
        id="theatre-seats"
        filter={["!", IS_LARGE]}
        minZoomLevel={SEATS_FROM_ZOOM}
        maxZoomLevel={24}
        style={style}
      />
    </ShapeSource>
  );
}
