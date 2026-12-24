/**
 * Pure: compiled alone for `yarn test:consent`, so it imports only relative,
 * dependency-free files.
 */

export type ConsentChoices = {
  friend_location_enabled: boolean;
  schedule_sharing_enabled: boolean;
  anonymous_analytics_enabled: boolean;
  background_tracking_enabled: boolean;
};

/**
 * The choices after `patch`, as they are saved.
 *
 * Background tracking needs a purpose — friends, or the crowd estimates — and
 * the database refuses a row that has it on without one. So turning off the
 * last purpose turns it off in the same save. Saved after, as it once was,
 * the first save was refused, and sharing one's location could not be turned
 * off at all.
 *
 * Asked for outright with no purpose it is passed on as it is: the database's
 * refusal is the right answer, and better than a switch that quietly does
 * nothing.
 */
export function mergeConsentChoices(
  previous: ConsentChoices,
  patch: Partial<ConsentChoices>
): ConsentChoices {
  const friendLocation = patch.friend_location_enabled ?? previous.friend_location_enabled;
  const analytics = patch.anonymous_analytics_enabled ?? previous.anonymous_analytics_enabled;
  return {
    friend_location_enabled: friendLocation,
    schedule_sharing_enabled: patch.schedule_sharing_enabled ?? previous.schedule_sharing_enabled,
    anonymous_analytics_enabled: analytics,
    background_tracking_enabled:
      patch.background_tracking_enabled ??
      (previous.background_tracking_enabled && (friendLocation || analytics)),
  };
}
