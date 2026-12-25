import { LineLayer } from "@rnmapbox/maps";
import { type ComponentProps, useMemo, useState } from "react";

import { ShapeSource } from "@/components/map/MapSource";
import { useTheme } from "@/components/ui";
import { useMapAnimated } from "@/lib/mapSettings";
import {
  NO_OUTLINES,
  type OutlinedRoom,
  outlineSlots,
  type OutlineSlots,
} from "@/lib/roomOutlineCore";

/** Quicker out than in: what you have closed should not linger. */
const FADE_IN_MS = 220;
const FADE_OUT_MS = 160;

type Geometry = GeoJSON.Geometry;
type LineStyle = NonNullable<ComponentProps<typeof LineLayer>["style"]>;

/**
 * The blue outline of the room you opened, which fades in, and out again when
 * its card closes. From one room to another, the two fade at the same time.
 */
export function RoomOutlines({
  floor,
  room,
  height,
}: {
  floor: number | null;
  room: OutlinedRoom<Geometry> | null;
  /** How far above the ground the outline is, from the room's `up`. */
  height: LineStyle["lineZOffset"];
}) {
  const [slots, setSlots] = useState<OutlineSlots<Geometry>>(NO_OUTLINES);
  const next = outlineSlots(slots, floor, room);
  if (next !== slots) setSlots(next);

  return (
    <>
      {([0, 1] as const).map((slot) => (
        <RoomOutline key={slot} slot={slot} room={next.rooms[slot]} isLit={next.lit === slot} height={height} />
      ))}
    </>
  );
}

function RoomOutline({
  slot,
  room,
  isLit,
  height,
}: {
  slot: number;
  room: OutlinedRoom<Geometry> | null;
  isLit: boolean;
  height: LineStyle["lineZOffset"];
}) {
  const { map: palette } = useTheme();
  const isAnimated = useMapAnimated();
  const fadeMs = isLit ? FADE_IN_MS : FADE_OUT_MS;
  const shape = useMemo(
    (): GeoJSON.FeatureCollection => ({
      type: "FeatureCollection",
      features: room
        ? [{ type: "Feature", geometry: room.geometry, properties: { up: room.up } }]
        : [],
    }),
    [room],
  );
  return (
    <ShapeSource id={`roomOutlineSource-${slot}`} shape={shape}>
      <LineLayer
        id={`room-outline-${slot}`}
        style={{
          lineColor: palette.accent,
          lineJoin: "round",
          lineWidth: 3,
          lineOpacity: isLit ? 1 : 0,
          lineOpacityTransition: { duration: isAnimated ? fadeMs : 0, delay: 0 },
          lineElevationReference: "ground",
          lineZOffset: height,
        }}
      />
    </ShapeSource>
  );
}
