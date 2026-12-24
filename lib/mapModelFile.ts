import { File, Paths } from "expo-file-system";

import { reportHandledError } from "@/lib/sentry";

/** FNV-1a: enough to tell one drawing of the school from the next. */
function fingerprint(bytes: Uint8Array): string {
  let hash = 0x811c9dc5;
  for (const byte of bytes) hash = Math.imul(hash ^ byte, 0x01000193);
  return (hash >>> 0).toString(36);
}

export type MapModel = { id: string; url: string };

/**
 * Puts a model where the map can load it from. The map takes a file and not
 * the bytes: a `data:` address leaves it waiting for ever.
 *
 * The name comes from the contents, so the same model is written once, and a
 * changed one gets a new id. The map keeps the model it first saw under an id.
 */
export function storeMapModel(name: string, bytes: Uint8Array): MapModel | null {
  try {
    const id = `${name}-${fingerprint(bytes)}`;
    const file = new File(Paths.cache, `${id}.glb`);
    if (!file.exists || file.size !== bytes.length) file.write(bytes);
    return { id, url: file.uri };
  } catch (error) {
    reportHandledError(error, { area: "map", operation: "storeMapModel" });
    return null;
  }
}
