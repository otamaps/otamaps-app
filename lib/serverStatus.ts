import { create } from "zustand";
import { isFetchCancellation } from "./networkErrors";
import { isGatewayFailure, isLoginUndecided } from "./offlineCore";

type Server = "db" | "wilma";

type ServerStatus = { unreachable: Record<Server, boolean> };

const useServerStatus = create<ServerStatus>(() => ({
  unreachable: { db: false, wilma: false },
}));

function setUnreachable(server: Server, value: boolean): void {
  if (useServerStatus.getState().unreachable[server] === value) return;
  useServerStatus.setState((state) => ({
    unreachable: { ...state.unreachable, [server]: value },
  }));
}

/**
 * `fetch`, noting whether the server answered. Kept per server because the
 * two can fail apart. A request we cancelled ourselves says nothing either
 * way, and so leaves the last answer standing.
 */
export async function trackedFetch(
  server: Server,
  input: string | Request | URL,
  init?: Parameters<typeof fetch>[1],
): Promise<Response> {
  try {
    const response = await fetch(input as Parameters<typeof fetch>[0], init);
    if (isLoginUndecided(String(input), response.status, response.headers.get("content-type"))) {
      // Supabase keeps the login only when the request itself fails, and then
      // tries again later.
      throw new Error(`Network request failed (HTTP ${response.status})`);
    }
    setUnreachable(server, isGatewayFailure(response.status));
    return response;
  } catch (error) {
    if (!isFetchCancellation(error, init?.signal)) setUnreachable(server, true);
    throw error;
  }
}

/** Whether what is on screen may be saved data, because a server is out of reach. */
export function useServerUnreachable(): boolean {
  return useServerStatus((state) => state.unreachable.db || state.unreachable.wilma);
}
