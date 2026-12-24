import { fetchOtaniemiMenu } from "@/lib/canteenMenu";
import { getQueueLabel, getQueueStatuses } from "@/lib/queueService";
import { useWhileVisible } from "@/lib/useWhileVisible";
import { useCallback, useEffect, useState } from "react";

const QUEUE_REFRESH_MS = 60_000;

/**
 * Today's food and the canteen queue in a line each, for the card at the top
 * of the Tänään tab. Asked for only while `active`, as the menu is a whole
 * web page of the caterer's. Best effort: either is `null` when not known.
 */
export function useLunchNow(active: boolean): { menu: string | null; queue: string | null } {
  const [menu, setMenu] = useState<string | null>(null);
  const [queue, setQueue] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    fetchOtaniemiMenu()
      .then((day) => {
        const dishes = (day?.sections ?? []).flatMap((section) => section.meals[0]?.name ?? []);
        if (!cancelled) setMenu(dishes.slice(0, 2).join(" · ") || null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [active]);

  useWhileVisible(
    useCallback(() => {
      if (!active) return () => undefined;
      let cancelled = false;
      const loadQueue = () => {
        getQueueStatuses()
          .then((statuses) => {
            const canteen = statuses.find((status) => status.slug === "ruokalinjasto");
            const known = canteen && !canteen.status_is_stale && canteen.status_level !== null;
            if (!cancelled) {
              setQueue(known ? `Jono ${getQueueLabel(canteen.status_level).toLocaleLowerCase("fi-FI")}` : null);
            }
          })
          // A queue that can no longer be read is not left standing as current.
          .catch(() => {
            if (!cancelled) setQueue(null);
          });
      };
      loadQueue();
      const timer = setInterval(loadQueue, QUEUE_REFRESH_MS);
      return () => {
        cancelled = true;
        clearInterval(timer);
      };
    }, [active]),
  );

  return { menu, queue };
}
