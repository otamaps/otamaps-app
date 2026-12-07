import SwiftUI
import WidgetKit

// The Home Screen and Lock Screen widgets: today's timetable, and lunch with
// the canteen queue and menu. They fetch nothing — Wilma needs the user's
// session, and the queue is only served to signed-in users — so they draw what
// the app last wrote to the shared App Group (`lib/widgetData.ts`), and lay out
// a timeline over the day so the current lesson moves on without the app.

/// Fixed brand colours, as in the Live Activity: the extension cannot read the
/// app's JS theme. Repeated from `constants/theme.ts`.
private let homeAccent = Color(red: 0x34 / 255, green: 0x78 / 255, blue: 0xF5 / 255)
/// Lunch, the same amber as on the Android lesson card.
private let lunchColor = Color(red: 0xF5 / 255, green: 0x9E / 255, blue: 0x0B / 255)

/// How long a queue reading is shown. Matches `QUEUE_FRESH_SECONDS` in
/// `lib/widgetDataCore.ts`: after this an old reading would pass for the
/// queue now.
private let queueFreshSeconds: TimeInterval = 20 * 60

// MARK: - Data

/// Mirrors `WidgetData` in `lib/widgetDataCore.ts`. Every field is optional, so
/// a widget built before a field existed reads newer data, and the reverse.
struct HomeWidgetData: Decodable {
  struct Segment: Decodable, Hashable {
    var title: String
    var room: String
    var start: Double
    var end: Double
    var isLunch: Bool?

    var startDate: Date { Date(timeIntervalSince1970: start) }
    var endDate: Date { Date(timeIntervalSince1970: end) }
  }

  struct Day: Decodable {
    var dayISO: String
    var label: String
    var segments: [Segment]
  }

  struct Lunch: Decodable {
    var dayISO: String
    var start: Double
    var end: Double
    var shift: Int?

    var startDate: Date { Date(timeIntervalSince1970: start) }
    var endDate: Date { Date(timeIntervalSince1970: end) }
  }

  struct Menu: Decodable {
    var dayISO: String
    var meals: [String]
  }

  struct Queue: Decodable {
    var level: Int?
    var label: String
    var color: String
    var checkedAt: Double
    var open: Bool

    /// Until when the reading may be shown.
    var freshUntil: Date { Date(timeIntervalSince1970: checkedAt + queueFreshSeconds) }
  }

  var day: Day?
  var lunch: Lunch?
  var menu: Menu?
  var queue: Queue?
}

enum HomeWidgetStore {
  /// Must match `widgetDataKey` in `LessonLiveActivityModule.swift`.
  private static let key = "homeWidgetData"

  /// The app's group is "group." plus its bundle ID. This extension's own ID is
  /// the app's with one more part on the end (`@bacons/apple-targets` makes it
  /// `<app>.widget`), so dropping that part finds the app's, for the store app
  /// and each build variant alike.
  private static var appGroup: String {
    let own = Bundle.main.bundleIdentifier ?? "fi.otamaps.ios.widget"
    let app = own.split(separator: ".").dropLast().joined(separator: ".")
    return "group." + app
  }

  static func load() -> HomeWidgetData? {
    guard let json = UserDefaults(suiteName: appGroup)?.string(forKey: key),
          let data = json.data(using: .utf8) else { return nil }
    return try? JSONDecoder().decode(HomeWidgetData.self, from: data)
  }
}

// MARK: - Formatting

private enum Fmt {
  /// "8.15", as Finnish writes times.
  static let time: DateFormatter = {
    let f = DateFormatter()
    f.locale = Locale(identifier: "fi_FI")
    f.dateFormat = "H.mm"
    return f
  }()

  /// "maanantai"
  static let weekday: DateFormatter = {
    let f = DateFormatter()
    f.locale = Locale(identifier: "fi_FI")
    f.dateFormat = "EEEE"
    return f
  }()

  /// The `YYYY-MM-DD` the app writes, in the phone's own calendar day.
  static let iso: DateFormatter = {
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_US_POSIX")
    f.calendar = Calendar(identifier: .gregorian)
    f.dateFormat = "yyyy-MM-dd"
    return f
  }()

  static func clock(_ date: Date) -> String { time.string(from: date) }

  static func range(_ start: Date, _ end: Date) -> String {
    "\(clock(start))–\(clock(end))"
  }

  /// "Tänään", "Huomenna", or the weekday, for the day `iso` names.
  static func relativeDay(_ iso: String, now: Date) -> String {
    if iso == Fmt.iso.string(from: now) { return "Tänään" }
    let tomorrow = Calendar.current.date(byAdding: .day, value: 1, to: now) ?? now
    if iso == Fmt.iso.string(from: tomorrow) { return "Huomenna" }
    guard let date = Fmt.iso.date(from: iso) else { return "" }
    return weekday.string(from: date).capitalized(with: Locale(identifier: "fi_FI"))
  }
}

/// Whether `iso` is today or later — a day the widget can still show.
private func isCurrentOrFuture(_ iso: String, now: Date) -> Bool {
  iso >= Fmt.iso.string(from: now)
}

private func startOfTomorrow(_ now: Date) -> Date {
  Calendar.current.startOfDay(
    for: Calendar.current.date(byAdding: .day, value: 1, to: now) ?? now)
}

private extension Color {
  /// "#RRGGBB" from the app.
  init?(hex: String) {
    let digits = hex.hasPrefix("#") ? String(hex.dropFirst()) : hex
    guard digits.count == 6, let value = UInt32(digits, radix: 16) else { return nil }
    self.init(
      red: Double((value >> 16) & 0xFF) / 255,
      green: Double((value >> 8) & 0xFF) / 255,
      blue: Double(value & 0xFF) / 255)
  }
}

private extension View {
  /// The widget's background. iOS 17 wants it declared, so the system can drop
  /// it in StandBy and tinted modes; iOS 16 has no such call and takes a plain
  /// background, with the padding iOS 17 adds by itself.
  @ViewBuilder
  func homeWidgetBackground() -> some View {
    if #available(iOSApplicationExtension 17.0, *) {
      containerBackground(for: .widget) { Color(uiColor: .systemBackground) }
    } else {
      padding().background(Color(uiColor: .systemBackground))
    }
  }
}

// MARK: - Timeline

struct HomeWidgetEntry: TimelineEntry {
  let date: Date
  let data: HomeWidgetData?
}

/// The moments a widget has to change: every lesson boundary still ahead, the
/// lunch window, and when the queue reading goes out of date. iOS draws each
/// entry at its time without the app, then asks again at midnight, when "today"
/// changes.
private func timeline(now: Date, data: HomeWidgetData?) -> Timeline<HomeWidgetEntry> {
  var moments: [Date] = [now]
  if let data {
    moments += (data.day?.segments ?? []).flatMap { [$0.startDate, $0.endDate] }
    if let lunch = data.lunch { moments += [lunch.startDate, lunch.endDate] }
    if let queue = data.queue { moments.append(queue.freshUntil) }
  }
  let midnight = startOfTomorrow(now)
  let entries = Set(moments.filter { $0 >= now && $0 < midnight })
    .sorted()
    .prefix(40)
    .map { HomeWidgetEntry(date: $0, data: data) }
  return Timeline(entries: Array(entries), policy: .after(midnight))
}

struct HomeWidgetProvider: TimelineProvider {
  func placeholder(in context: Context) -> HomeWidgetEntry {
    HomeWidgetEntry(date: .now, data: .preview)
  }

  func getSnapshot(in context: Context, completion: @escaping (HomeWidgetEntry) -> Void) {
    // The gallery shows a sample rather than an empty "open the app" widget.
    let data = context.isPreview ? (HomeWidgetStore.load() ?? .preview) : HomeWidgetStore.load()
    completion(HomeWidgetEntry(date: .now, data: data))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<HomeWidgetEntry>) -> Void) {
    completion(timeline(now: .now, data: HomeWidgetStore.load()))
  }
}

extension HomeWidgetData {
  /// A made-up day for the widget gallery and placeholders.
  static var preview: HomeWidgetData {
    let today = Calendar.current.startOfDay(for: .now)
    func at(_ h: Int, _ m: Int) -> Double {
      today.addingTimeInterval(TimeInterval(h * 3600 + m * 60)).timeIntervalSince1970
    }
    let iso = Fmt.iso.string(from: .now)
    return HomeWidgetData(
      day: Day(dayISO: iso, label: "", segments: [
        Segment(title: "ENA04.1", room: "A101", start: at(8, 15), end: at(9, 30)),
        Segment(title: "MAA05.2", room: "B203", start: at(9, 45), end: at(11, 0)),
        Segment(title: "Lounas", room: "", start: at(11, 5), end: at(11, 40), isLunch: true),
        Segment(title: "FY03.1", room: "C110", start: at(11, 45), end: at(13, 0)),
        Segment(title: "HI02.3", room: "A204", start: at(13, 15), end: at(14, 30)),
      ]),
      lunch: Lunch(dayISO: iso, start: at(11, 5), end: at(11, 40), shift: 2),
      menu: Menu(dayISO: iso, meals: ["Broileria kookoskastikkeessa", "Kasviskeitto"]),
      queue: nil)
  }
}

// MARK: - Timetable widget

private struct TimetableRow: View {
  let segment: HomeWidgetData.Segment
  let now: Date

  private var isCurrent: Bool { segment.startDate <= now && now < segment.endDate }
  private var isPast: Bool { segment.endDate <= now }
  private var tint: Color { segment.isLunch == true ? lunchColor : homeAccent }

  var body: some View {
    HStack(spacing: 8) {
      // Marks the lesson under way; a clear bar the eye finds at a glance.
      Capsule()
        .fill(isCurrent ? tint : Color.clear)
        .frame(width: 3)
      Text(Fmt.clock(segment.startDate))
        .font(.caption.weight(.semibold))
        .monospacedDigit()
        .foregroundStyle(isCurrent ? tint : .secondary)
        .frame(width: 36, alignment: .leading)
      if segment.isLunch == true {
        Image(systemName: "fork.knife")
          .font(.caption2.weight(.bold))
          .foregroundStyle(lunchColor)
      }
      Text(segment.title)
        .font(.subheadline.weight(isCurrent ? .bold : .semibold))
        .lineLimit(1)
        .minimumScaleFactor(0.8)
      Spacer(minLength: 4)
      if !segment.room.isEmpty {
        Text(segment.room)
          .font(.caption)
          .foregroundStyle(.secondary)
          .lineLimit(1)
      }
    }
    .frame(maxHeight: 22)
    .opacity(isPast ? 0.4 : 1)
  }
}

/// A short message in place of the list, for the states with nothing to list.
private struct WidgetMessage: View {
  let symbol: String
  let title: String
  let detail: String

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Image(systemName: symbol)
        .font(.title3.weight(.semibold))
        .foregroundStyle(homeAccent)
      Spacer(minLength: 0)
      Text(title)
        .font(.headline)
      Text(detail)
        .font(.caption)
        .foregroundStyle(.secondary)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
  }
}

struct TimetableWidgetView: View {
  let entry: HomeWidgetEntry
  @Environment(\.widgetFamily) private var family

  /// How many rows fit. Measured against the system's medium and large sizes
  /// with the row height above.
  private var capacity: Int { family == .systemLarge ? 9 : 4 }

  var body: some View {
    let now = entry.date
    Group {
      if let day = entry.data?.day, isCurrentOrFuture(day.dayISO, now: now) {
        if day.segments.isEmpty {
          WidgetMessage(
            symbol: "calendar", title: "Ei tunteja",
            detail: Fmt.relativeDay(day.dayISO, now: now))
        } else if day.segments.allSatisfy({ $0.endDate <= now }) {
          WidgetMessage(
            symbol: "checkmark.circle", title: "Koulupäivä päättyi",
            detail: "Avaa OtaMaps nähdäksesi seuraavan päivän.")
        } else {
          list(day: day, now: now)
        }
      } else {
        // Nothing written yet, signed out, or a day that has passed: the app
        // is what brings it up to date.
        WidgetMessage(
          symbol: "calendar", title: "Lukujärjestys",
          detail: "Avaa OtaMaps päivittääksesi.")
      }
    }
    .homeWidgetBackground()
  }

  private func list(day: HomeWidgetData.Day, now: Date) -> some View {
    // The window starts at the first lesson not yet over, so the medium size
    // shows what is left of the day rather than the morning that has gone.
    let firstOpen = day.segments.firstIndex { $0.endDate > now } ?? 0
    let start = max(0, min(firstOpen, day.segments.count - capacity))
    let shown = Array(day.segments[start..<min(day.segments.count, start + capacity)])
    let more = day.segments.count - (start + shown.count)

    return VStack(alignment: .leading, spacing: 6) {
      HStack {
        Text(Fmt.relativeDay(day.dayISO, now: now))
          .font(.caption.weight(.bold))
          .foregroundStyle(homeAccent)
        Spacer()
        if more > 0 {
          Text("+\(more) muuta")
            .font(.caption2)
            .foregroundStyle(.secondary)
        }
      }
      ForEach(shown, id: \.self) { segment in
        TimetableRow(segment: segment, now: now)
      }
      Spacer(minLength: 0)
    }
  }
}

struct TimetableWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "TimetableWidget", provider: HomeWidgetProvider()) { entry in
      TimetableWidgetView(entry: entry)
    }
    .configurationDisplayName("Lukujärjestys")
    .description("Päivän tunnit ja luokat.")
    .supportedFamilies([.systemMedium, .systemLarge])
  }
}

// MARK: - Lunch widget

/// What the lunch widget has to say at a moment, worked out once for every size.
private struct LunchState {
  let lunch: HomeWidgetData.Lunch?
  let dayLabel: String?
  let meals: [String]
  let queue: HomeWidgetData.Queue?

  init(data: HomeWidgetData?, now: Date) {
    let lunch = data?.lunch.flatMap { isCurrentOrFuture($0.dayISO, now: now) ? $0 : nil }
    self.lunch = lunch
    // Named only when it is not today's: after school the app moves on to
    // the next school day.
    dayLabel = lunch.flatMap {
      let label = Fmt.relativeDay($0.dayISO, now: now)
      return label == "Tänään" ? nil : label
    }
    // The menu of the same day as the lunch shown, or else today's.
    let menuDay = lunch?.dayISO ?? Fmt.iso.string(from: now)
    meals = data?.menu.flatMap { $0.dayISO == menuDay ? $0.meals : nil } ?? []
    // Only a recent reading taken while reporting was open means anything.
    queue = data?.queue.flatMap { $0.open && now < $0.freshUntil ? $0 : nil }
  }

  var shiftText: String? {
    lunch?.shift.map { "\($0). vuoro" }
  }
}

private struct QueueLine: View {
  let queue: HomeWidgetData.Queue

  var body: some View {
    HStack(spacing: 5) {
      Circle()
        .fill(Color(hex: queue.color) ?? .gray)
        .frame(width: 8, height: 8)
      Text("Jono: \(queue.label)")
        .font(.caption.weight(.semibold))
        .lineLimit(1)
        .minimumScaleFactor(0.8)
    }
  }
}

struct LunchWidgetView: View {
  let entry: HomeWidgetEntry
  @Environment(\.widgetFamily) private var family

  var body: some View {
    let state = LunchState(data: entry.data, now: entry.date)
    switch family {
    case .accessoryRectangular:
      rectangular(state)
    case .accessoryInline:
      inline(state)
    case .systemMedium:
      HStack(alignment: .top, spacing: 14) {
        summary(state, now: entry.date)
        Divider()
        menu(state, lines: 3)
      }
      .homeWidgetBackground()
    default:
      VStack(alignment: .leading, spacing: 6) {
        summary(state, now: entry.date)
        if state.lunch != nil || state.queue != nil {
          Spacer(minLength: 0)
        }
        menu(state, lines: state.lunch == nil ? 4 : 2)
      }
      .homeWidgetBackground()
    }
  }

  @ViewBuilder
  private func summary(_ state: LunchState, now: Date) -> some View {
    VStack(alignment: .leading, spacing: 3) {
      HStack(spacing: 5) {
        Image(systemName: "fork.knife")
          .font(.caption.weight(.bold))
        Text(state.dayLabel.map { "Lounas · \($0)" } ?? "Lounas")
          .font(.caption.weight(.bold))
          .lineLimit(1)
      }
      .foregroundStyle(lunchColor)

      if let lunch = state.lunch {
        Text(Fmt.range(lunch.startDate, lunch.endDate))
          .font(.title3.weight(.bold))
          .monospacedDigit()
          .lineLimit(1)
          .minimumScaleFactor(0.7)
          .opacity(lunch.endDate <= now ? 0.4 : 1)
        if let shift = state.shiftText {
          Text(shift)
            .font(.caption)
            .foregroundStyle(.secondary)
        }
      }
      if let queue = state.queue {
        QueueLine(queue: queue)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  @ViewBuilder
  private func menu(_ state: LunchState, lines: Int) -> some View {
    if state.meals.isEmpty {
      if state.lunch == nil {
        Text("Avaa OtaMaps päivittääksesi.")
          .font(.caption)
          .foregroundStyle(.secondary)
      }
    } else {
      VStack(alignment: .leading, spacing: 3) {
        ForEach(Array(state.meals.prefix(lines).enumerated()), id: \.offset) { _, meal in
          Text(meal)
            .font(.caption)
            .foregroundStyle(.secondary)
            .lineLimit(lines > 2 ? 2 : 1)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  @ViewBuilder
  private func rectangular(_ state: LunchState) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      Label(state.dayLabel.map { "Lounas · \($0)" } ?? "Lounas", systemImage: "fork.knife")
        .font(.caption.weight(.bold))
        .widgetAccentable()
      if let lunch = state.lunch {
        Text(Fmt.range(lunch.startDate, lunch.endDate))
          .font(.headline)
          .monospacedDigit()
      }
      if let queue = state.queue {
        Text("Jono: \(queue.label)")
          .font(.caption)
      } else if let meal = state.meals.first {
        Text(meal)
          .font(.caption)
          .lineLimit(1)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .lockScreenBackground()
  }

  @ViewBuilder
  private func inline(_ state: LunchState) -> some View {
    if let lunch = state.lunch {
      Label("Lounas \(Fmt.clock(lunch.startDate))", systemImage: "fork.knife")
        .lockScreenBackground()
    } else {
      Label("Lounas", systemImage: "fork.knife")
        .lockScreenBackground()
    }
  }
}

private extension View {
  /// Lock Screen widgets have no background of their own, but iOS 17 still
  /// expects one declared, and shows a placeholder message without it.
  @ViewBuilder
  func lockScreenBackground() -> some View {
    if #available(iOSApplicationExtension 17.0, *) {
      containerBackground(for: .widget) { Color.clear }
    } else {
      self
    }
  }
}

struct LunchWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "LunchWidget", provider: HomeWidgetProvider()) { entry in
      LunchWidgetView(entry: entry)
    }
    .configurationDisplayName("Lounas")
    .description("Oma lounasvuoro, ruokalan jono ja päivän ruoka.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline])
  }
}
