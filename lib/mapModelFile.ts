import { File, Paths } from "expo-file-system";
import * as Updates from "expo-updates";
import { Platform } from "react-native";

import { type ColouredFace, glbFromFaces } from "@/lib/glbCore";
import { dataHash, parseSavedModels, withSavedModel } from "@/lib/mapModelKeyCore";
import type { LngLat } from "@/lib/mapShapeCore";
import { reportHandledError } from "@/lib/sentry";

/**
 * FNV-1a: enough to tell one drawing of the school from the next. Four bytes
 * at a time, which is what a GLB file is made of: byte by byte, this took
 * longer than drawing the floor.
 */
function fingerprint(bytes: Uint8Array): string {
  const words = new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength >> 2);
  let hash = 0x811c9dc5;
  for (let i = 0; i < words.length; i++) hash = Math.imul(hash ^ words[i], 0x01000193);
  return (hash >>> 0).toString(36);
}

export type MapModel = { id: string; url: string };

/**
 * On Android the map library takes the address apart and puts it together
 * again (`RNMBXModels.kt`), and Java leaves out the empty host: `file:///data`
 * came out as `file:/data`, which the map cannot open, and no model showed.
 * Two more slashes come out as the right address.
 */
function mapAddress(uri: string): string {
  return Platform.OS === "android" ? uri.replace(/^file:\/{3}/, "file://///") : uri;
}

/**
 * Puts a model where the map can load it from. The map takes a file and not
 * the bytes: a `data:` address leaves it waiting for ever.
 *
 * The name comes from the contents, so the same model is written once, and a
 * changed one gets a new id. The map keeps the model it first saw under an id.
 */
function storeMapModel(name: string, bytes: Uint8Array): MapModel | null {
  try {
    const id = `${name}-${fingerprint(bytes)}`;
    const file = new File(Paths.cache, `${id}.glb`);
    if (!file.exists || file.size !== bytes.length) file.write(bytes);
    return { id, url: mapAddress(file.uri) };
  } catch (error) {
    reportHandledError(error, { area: "map", operation: "storeMapModel" });
    return null;
  }
}

export type PlacedModel = MapModel & { anchor: LngLat };

/**
 * The model by this name, drawn only when none is saved that was drawn from
 * the same `source`: all that its look depends on, or a hash of it.
 *
 * The code that draws it counts too, and every build and every update over the
 * air has an id of its own. While developing there is none, so there it is
 * always drawn afresh, or a change to the code would not show.
 */
export function mapModel(
  name: string,
  source: unknown,
  draw: () => { anchor: LngLat; faces: ColouredFace[] } | null,
): PlacedModel | null {
  const code = __DEV__ ? null : Updates.updateId;
  const from = `${code}-${dataHash(source)}`;
  const list = new File(Paths.cache, `map-model-${name}.json`);
  if (code) {
    try {
      const saved = list.exists ? parseSavedModels(list.textSync()) : [];
      const found = saved.find((entry) => entry.from === from);
      const file = found && new File(Paths.cache, `${found.id}.glb`);
      // The system may have emptied the cache in part.
      if (file?.exists && file.size > 0) {
        return { id: found!.id, url: mapAddress(file.uri), anchor: found!.anchor };
      }
    } catch (error) {
      reportHandledError(error, { area: "map", operation: "readMapModel" });
    }
  }

  const drawn = draw();
  const stored = drawn && storeMapModel(name, glbFromFaces(drawn.faces));
  if (!stored) return null;
  if (code) {
    try {
      const saved = list.exists ? parseSavedModels(list.textSync()) : [];
      list.write(JSON.stringify(withSavedModel(saved, { from, id: stored.id, anchor: drawn.anchor })));
    } catch (error) {
      // It is drawn again next time.
      reportHandledError(error, { area: "map", operation: "listMapModel" });
    }
  }
  return { ...stored, anchor: drawn.anchor };
}
