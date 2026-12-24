// friendsHandler.ts

import { getBeaconRooms } from "@/lib/bleLocationService";
import type { FriendPlace } from "@/lib/friendPresenceCore";
import { getUser } from "@/lib/getUserHandle";
import { isTransientNetworkError } from "@/lib/networkErrors";
import { getSessionOrSaved } from "@/lib/savedSession";
import { fetchFriendsWeekLessons, type SharedScheduleLesson } from "@/lib/sharedSchedule";
import { supabase } from "@/lib/supabase";
import { formatLocalISO, getMondayOfWeek } from "@/lib/wilma/scheduleDates";
import AsyncStorage from "@react-native-async-storage/async-storage";

/** The list as it was kept before it was tied to an account. */
const LEGACY_CACHE_KEY = "cached_friends";
/** Per account, so the next person to sign in on this phone never sees it. */
const cacheKey = (userId: string) => `cached_friends:${userId}`;

export type Friend = {
  id: string;
  name: string;
  class: string;
  code: string;
  color: string;
  lastSeen: string | null;
  location: [number, number] | null;
  floor: number | null;
  /** The room of the beacon they were last near. */
  room_id: string | null;
  /** What they have shared of this week's timetable. */
  lessons: SharedScheduleLesson[];
};

/** A friend with where they are worked out, as every screen shows them. */
export type PlacedFriend = Friend & { place: FriendPlace };

type FriendLocationRow = {
  user_id: string;
  x: number | null;
  y: number | null;
  floor: number | null;
  updated_at: string | null;
  beacons: unknown;
};

type FriendProfileRow = {
  id: string;
  name: string;
  class: string;
  code: string;
  color: string;
};

function strongestBeaconId(beacons: unknown): string | null {
  if (!Array.isArray(beacons) || beacons.length === 0) return null;
  const candidates = beacons.filter(
    (beacon): beacon is { id: string | number; distance: number } =>
      Boolean(beacon) &&
      typeof beacon === "object" &&
      "id" in beacon &&
      "distance" in beacon &&
      typeof beacon.distance === "number"
  );
  if (candidates.length === 0) return null;
  return String(
    candidates.reduce((closest, candidate) =>
      candidate.distance < closest.distance ? candidate : closest
    ).id
  );
}

/**
 * How long this week's shared lessons are kept. The friends are fetched every
 * 30 seconds and a timetable changes a few times a term; short all the same,
 * so that a friend who stops sharing is gone from the map within minutes.
 */
const LESSONS_TTL_MS = 5 * 60_000;
let lessonsMemo: {
  key: string;
  at: number;
  lessons: Map<string, SharedScheduleLesson[]>;
} | null = null;

/** Throws when they cannot be fetched and none are kept. */
async function weekLessons(
  userId: string,
  friendIds: string[]
): Promise<Map<string, SharedScheduleLesson[]>> {
  const weekStart = formatLocalISO(getMondayOfWeek(0));
  const key = [userId, weekStart, ...[...friendIds].sort()].join(",");
  if (lessonsMemo?.key === key && Date.now() - lessonsMemo.at < LESSONS_TTL_MS) {
    return lessonsMemo.lessons;
  }
  const lessons = await fetchFriendsWeekLessons(friendIds, weekStart);
  lessonsMemo = { key, at: Date.now(), lessons };
  return lessons;
}

// fetch and combine from Supabase
const fetchFriendsFromSupabase = async (saved: Friend[]): Promise<Friend[]> => {
  const user = await getUser();
  if (!user) return [];

  const { data: relations, error: relationError } = await supabase
    .from("relations")
    .select("subject,object")
    .eq("status", "friends")
    .or(`subject.eq.${user.id},object.eq.${user.id}`);
  if (relationError) throw relationError;

  const friendIds = Array.from(
    new Set(
      (relations ?? []).map((relation) =>
        relation.subject === user.id ? relation.object : relation.subject
      )
    )
  ).filter((id) => id !== user.id);
  if (friendIds.length === 0) return [];

  const [profileResult, locationResult, lessons] = await Promise.all([
    supabase
      .from("users_ff")
      .select("id,name,class,code,color")
      .in("id", friendIds)
      .returns<FriendProfileRow[]>(),
    supabase
      .from("locations")
      .select("user_id,x,y,floor,updated_at,beacons")
      .in("user_id", friendIds)
      .returns<FriendLocationRow[]>(),
    // The positions are worth showing without them, so a failure here falls
    // back to the lessons saved with the list rather than failing it.
    weekLessons(user.id, friendIds).catch(
      () => new Map(saved.map((friend) => [friend.id, friend.lessons ?? []]))
    ),
  ]);

  if (profileResult.error) throw profileResult.error;
  if (locationResult.error) throw locationResult.error;
  const users = profileResult.data ?? [];
  const locations = locationResult.data ?? [];

  const beaconOf = new Map(
    locations.map((row) => [row.user_id, strongestBeaconId(row.beacons)])
  );
  const beaconRooms = await getBeaconRooms(
    [...new Set(beaconOf.values())].filter((id): id is string => id !== null)
  );

  return users.map((friend) => {
    const location = locations.find((row) => row.user_id === friend.id);
    const beaconId = beaconOf.get(friend.id);
    return {
      ...friend,
      lastSeen: location?.updated_at || null,
      location:
        typeof location?.x === "number" && typeof location?.y === "number"
          ? [location.x, location.y]
          : null,
      floor: typeof location?.floor === "number" ? location.floor : null,
      room_id: (beaconId && beaconRooms.get(beaconId)) || null,
      lessons: lessons.get(friend.id) ?? [],
    };
  });
};

// Save to AsyncStorage
const cacheFriends = async (userId: string, friends: Friend[]) => {
  try {
    await AsyncStorage.removeItem(LEGACY_CACHE_KEY);
    await AsyncStorage.setItem(cacheKey(userId), JSON.stringify(friends));
  } catch (err) {
    console.warn("Failed to cache friends", err);
  }
};

// Get from AsyncStorage
const getCachedFriends = async (userId: string): Promise<Friend[] | null> => {
  try {
    const raw = await AsyncStorage.getItem(cacheKey(userId));
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.warn("Failed to load cached friends", err);
    return null;
  }
};

/**
 * The friends list. When the server cannot be reached this is the saved one,
 * positions and all: each carries its own age, and `friendPlace` stops showing
 * a position as a place once it is half an hour old.
 */
export const getFriends = async (forceRefresh = false): Promise<Friend[]> => {
  const { session, offline } = await getSessionOrSaved();
  const userId = session?.user.id;
  if (!userId) return [];

  const cached = await getCachedFriends(userId);
  if (!forceRefresh && cached) return cached;
  if (offline) {
    // Not an empty list, which would say this person has no friends.
    if (!cached) throw new Error("Could not connect to the server");
    return cached;
  }

  try {
    const fresh = await fetchFriendsFromSupabase(cached ?? []);
    await cacheFriends(userId, fresh);
    return fresh;
  } catch (error) {
    if (cached && isTransientNetworkError(error)) return cached;
    throw error;
  }
};


export const getRequests = async () => {
  const user = await getUser();
  if (!user?.id) {
    console.log("Error fetching user");
    return [];
  }

  const { data: requests, error: requestsError } = await supabase
    .from("relations")
    .select("*")
    .eq("status", "request")
    .eq("object", user.id);

  if (requestsError) {
    console.log("Error fetching requests:", requestsError);
    return [];
  }

  return requests;
};

// export const handleStopSharing = async (friendId: string) => {
//   const user = await getUser();
//   const { data: location, error: locationError } = await supabase
//     .from("locations")
//     .select("shared_to")
//     .eq("user_id", user.id)
//     .single();

//   if (locationError) {
//     console.log("Error fetching locations:", locationError);
//     return;
//   }

//   const sharedTo = location?.shared_to || [];
//   const updatedSharedTo = sharedTo.filter((id: any) => id !== friendId);

//   const { error: stopSharingError } = await supabase
//     .from("locations")
//     .update({ shared_to: updatedSharedTo })
//     .eq("user_id", user.id);

//   if (stopSharingError) {
//     console.log("Error updating shared_to:", stopSharingError);
//   }
// };

export const handleBlockFriend = async (friendId: string) => {
  const user = await getUser();
  if (!user) {
    throw new Error("Käyttäjä ei ole kirjautunut sisään.");
  }

  const { error: removeError } = await supabase
    .from("relations")
    .delete()
    .or(
      `and(subject.eq.${friendId},object.eq.${user.id}),and(subject.eq.${user.id},object.eq.${friendId})`
    );

  if (removeError) {
    throw removeError;
  }

  const { error: blockError } = await supabase.from("relations").insert({
    subject: user.id,
    object: friendId,
    status: "blocked",
  });

  if (blockError) {
    throw blockError;
  }
};

export const handleRemoveFriend = async (friendId: string) => {
  const user = await getUser();
  if (!user) {
    throw new Error("Käyttäjä ei ole kirjautunut sisään.");
  }

  const { error: removeError } = await supabase
    .from("relations")
    .delete()
    .eq("status", "friends")
    .or(
      `and(subject.eq.${friendId},object.eq.${user.id}),and(subject.eq.${user.id},object.eq.${friendId})`
    );

  if (removeError) {
    throw removeError;
  }
};

/** Sends a report of a user to the admins. */
export const reportFriend = async (friendId: string, reason: string): Promise<void> => {
  const { error } = await supabase
    .from("reports")
    .insert([{ user_id: friendId, reason }]);
  if (error) throw error;
};

/** A person found by friend code, or one who has sent this user a request. */
export type FriendCandidate = {
  id: string;
  name?: string;
  class?: string;
  color?: string;
  code?: string;
};

/** How the signed-in user already stands with a person found by code. */
export type FriendCodeRelation = "self" | "none" | "request" | "friends";

async function requireUserId(): Promise<string> {
  const user = await getUser();
  if (!user?.id) throw new Error("Käyttäjä ei ole kirjautunut sisään.");
  return user.id;
}

/** The `or` filter matching a relation between two people in either direction. */
function eitherDirection(a: string, b: string): string {
  return `and(subject.eq.${a},object.eq.${b}),and(subject.eq.${b},object.eq.${a})`;
}

/**
 * The people who have sent the signed-in user a friend request. Throws on a
 * failed read, so the screen can tell "no requests" from "could not load".
 */
export const fetchIncomingRequesters = async (): Promise<FriendCandidate[]> => {
  const userId = await requireUserId();

  const { data: requests, error: requestsError } = await supabase
    .from("relations")
    .select("subject")
    .eq("status", "request")
    .eq("object", userId);
  if (requestsError) throw requestsError;

  const ids = Array.from(new Set((requests ?? []).map((row) => row.subject)));
  if (ids.length === 0) return [];

  const { data: users, error: usersError } = await supabase
    .from("users_public")
    .select("*")
    .in("id", ids)
    .returns<FriendCandidate[]>();
  if (usersError) throw usersError;
  return users ?? [];
};

/**
 * Looks a person up by their six-digit friend code. `null` when no one has
 * the code, or when that person has blocked the signed-in user, which is
 * deliberately indistinguishable from not found. Throws on a failed read.
 */
export const findUserByFriendCode = async (
  code: string,
): Promise<{ user: FriendCandidate; relation: FriendCodeRelation } | null> => {
  const userId = await requireUserId();

  const { data: found, error: findError } = await supabase
    .from("users_public")
    .select("*")
    .eq("code", code)
    .maybeSingle<FriendCandidate>();
  if (findError) throw findError;
  if (!found) return null;
  if (found.id === userId) return { user: found, relation: "self" };

  const { data: relations, error: relationsError } = await supabase
    .from("relations")
    .select("subject,object,status")
    .or(eitherDirection(userId, found.id));
  if (relationsError) throw relationsError;

  const rows = relations ?? [];
  if (rows.some((row) => row.status === "blocked" && row.subject === found.id)) {
    return null;
  }
  const relation: FriendCodeRelation = rows.some((row) => row.status === "friends")
    ? "friends"
    : rows.some((row) => row.status === "request")
      ? "request"
      : "none";
  return { user: found, relation };
};

/**
 * Sends a friend request. Does nothing when the two already have a relation
 * of any kind, as before; the database decides whether the insert is allowed.
 *
 * Returns whether a request was actually sent. A relation the search did not
 * show (this user has blocked the other) also stops the send, and the screen
 * must not then claim "Pyydetty".
 */
export const sendFriendRequest = async (friendId: string): Promise<boolean> => {
  const userId = await requireUserId();
  if (friendId === userId) return false;

  const { data: relations, error: relationsError } = await supabase
    .from("relations")
    .select("status")
    .or(eitherDirection(userId, friendId));
  if (relationsError) throw relationsError;
  if (relations && relations.length > 0) return false;

  const { error } = await supabase.from("relations").insert({
    subject: userId,
    object: friendId,
    status: "request",
  });
  if (error) throw error;
  return true;
};

export const acceptFriendRequest = async (requesterId: string): Promise<void> => {
  const userId = await requireUserId();
  const { error } = await supabase
    .from("relations")
    .update({ status: "friends" })
    .or(eitherDirection(userId, requesterId));
  if (error) throw error;
};

export const rejectFriendRequest = async (requesterId: string): Promise<void> => {
  const userId = await requireUserId();
  const { error } = await supabase
    .from("relations")
    .delete()
    .or(eitherDirection(userId, requesterId));
  if (error) throw error;
};
