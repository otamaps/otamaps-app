import CoreLocation
import ExpoModulesCore
import UIKit

/// Has iOS watch for the school's beacons, and tells JavaScript when it has
/// woken the app for one. The position itself still comes from the Bluetooth
/// scan: this only gets the app a few seconds to do it in.
public class BeaconWakeModule: Module {
  private var watcher: BeaconWatcher?

  public func definition() -> ModuleDefinition {
    Name("BeaconWake")

    Events("onWake")

    Function("apiVersion") { 1 }

    // At once and not at the first call: when iOS starts the app for a beacon,
    // it hands the event over as soon as a location manager has a delegate.
    OnCreate {
      DispatchQueue.main.async { [weak self] in
        guard let self else { return }
        self.watcher = BeaconWatcher { [weak self] in self?.sendEvent("onWake", [:]) }
      }
    }

    // The event that started the app comes before JavaScript is listening.
    OnStartObserving {
      DispatchQueue.main.async { [weak self] in self?.watcher?.listenerIsReady() }
    }

    /// Watches for any beacon with `uuid`, and for each room in `minors`.
    AsyncFunction("watch") { (uuid: String, major: Int, minors: [Int]) in
      guard let uuid = UUID(uuidString: uuid) else { return }
      self.watcher?.watch(uuid: uuid, major: major, minors: minors)
    }
    .runOnQueue(.main)

    AsyncFunction("stop") { self.watcher?.stop() }
      .runOnQueue(.main)

    /// For the diagnostics screen.
    AsyncFunction("status") { () -> [String: Any] in self.watcher?.status() ?? [:] }
      .runOnQueue(.main)
  }
}

/// Everything here runs on the main thread.
private final class BeaconWatcher: NSObject, CLLocationManagerDelegate {
  private static let prefix = "otamaps-beacon-"
  private static let school = prefix + "school"
  private static let lastWakeKey = "otamaps_beacon_wake_last"
  private static let wakeCountKey = "otamaps_beacon_wake_count"
  /// A phone at the edge of a beacon's reach goes in and out of it all lesson
  /// long, and each time would cost a scan and an upload.
  private static let minimumInterval: TimeInterval = 20
  /// iOS gives about ten seconds for an event. This asks for the rest of what
  /// a scan and an upload on a slow network take.
  private static let workTime: TimeInterval = 25

  private let manager = CLLocationManager()
  private let onWake: () -> Void
  private var listening = false
  private var wakeIsWaiting = false
  private var lastWake: Date?
  private var work = UIBackgroundTaskIdentifier.invalid

  init(onWake: @escaping () -> Void) {
    self.onWake = onWake
    super.init()
    manager.delegate = self
  }

  private var isAllowed: Bool {
    manager.authorizationStatus == .authorizedAlways
      && manager.accuracyAuthorization == .fullAccuracy
      && CLLocationManager.isMonitoringAvailable(for: CLBeaconRegion.self)
  }

  private var ownRegions: [CLRegion] {
    manager.monitoredRegions.filter { $0.identifier.hasPrefix(Self.prefix) }
  }

  func watch(uuid: UUID, major: Int, minors: [Int]) {
    guard isAllowed else { return stop() }
    let school = CLBeaconRegion(uuid: uuid, identifier: Self.school)
    // Also when the screen is lit inside the school, which is when a friend
    // looking at the map is best served by a fresh place.
    school.notifyEntryStateOnDisplay = true
    var wanted = [Self.school: school]
    // iOS watches 20 regions for an app at most.
    for minor in minors.prefix(19) {
      guard let major = CLBeaconMajorValue(exactly: major),
        let minor = CLBeaconMinorValue(exactly: minor)
      else { continue }
      let identifier = "\(Self.prefix)\(minor)"
      wanted[identifier] = CLBeaconRegion(uuid: uuid, major: major, minor: minor, identifier: identifier)
    }
    // Those already watched are left alone: starting anew forgets whether the
    // phone is inside, and reports it again.
    let watched = ownRegions
    for region in watched where wanted[region.identifier] == nil {
      manager.stopMonitoring(for: region)
    }
    let known = Set(watched.map(\.identifier))
    for (identifier, region) in wanted where !known.contains(identifier) {
      manager.startMonitoring(for: region)
    }
  }

  func stop() {
    ownRegions.forEach(manager.stopMonitoring)
  }

  func listenerIsReady() {
    listening = true
    guard wakeIsWaiting else { return }
    wakeIsWaiting = false
    onWake()
  }

  func status() -> [String: Any] {
    let defaults = UserDefaults.standard
    return [
      "allowed": isAllowed,
      "watching": ownRegions.count,
      "wakeCount": defaults.integer(forKey: Self.wakeCountKey),
      "lastWakeAt": defaults.double(forKey: Self.lastWakeKey) * 1000,
    ]
  }

  // Called for going in and out of a region, and for the lit screen.
  func locationManager(
    _ manager: CLLocationManager, didDetermineState state: CLRegionState, for region: CLRegion
  ) {
    guard region.identifier.hasPrefix(Self.prefix), state != .unknown else { return }
    // Nothing is heard any more after leaving the school.
    if region.identifier == Self.school && state == .outside { return }
    wake()
  }

  private func wake() {
    guard UIApplication.shared.applicationState != .active else { return }
    if let lastWake, Date().timeIntervalSince(lastWake) < Self.minimumInterval { return }
    lastWake = Date()
    let defaults = UserDefaults.standard
    defaults.set(Date().timeIntervalSince1970, forKey: Self.lastWakeKey)
    defaults.set(defaults.integer(forKey: Self.wakeCountKey) + 1, forKey: Self.wakeCountKey)

    endWork()
    work = UIApplication.shared.beginBackgroundTask(withName: "beacon-wake") { [weak self] in
      self?.endWork()
    }
    let started = work
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.workTime) { [weak self] in
      if self?.work == started { self?.endWork() }
    }

    if listening { onWake() } else { wakeIsWaiting = true }
  }

  private func endWork() {
    guard work != .invalid else { return }
    UIApplication.shared.endBackgroundTask(work)
    work = .invalid
  }
}
