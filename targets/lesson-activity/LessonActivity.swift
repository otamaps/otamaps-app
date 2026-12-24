import ActivityKit
import CoreText
import SwiftUI
import UIKit
import WidgetKit

/// Fixed brand colours. The extension cannot read the app's JS theme, so the
/// accent is repeated here from `constants/theme.ts`.
private let accent = Color(red: 0x34 / 255, green: 0x78 / 255, blue: 0xF5 / 255)

/// The card's background, translucent so the wallpaper shows through. Chosen
/// from the appearance the app sends rather than read from the environment: on
/// newer iOS versions the Lock Screen hands a Live Activity a dark colour
/// scheme whatever the phone is set to, or one that follows the wallpaper.
private let cardBackgroundDark = Color(white: 0.11, opacity: 0.86)
private let cardBackgroundLight = Color(white: 1.0, opacity: 0.90)

/// A relative countdown to `date`, e.g. "12:04". Live Activity views are only
/// re-rendered by the system on a content update, so a plain formatted string
/// would freeze — `Text(timerInterval:)` is one of the few things that keeps
/// ticking on its own.
///
/// The range's upper bound is never earlier than now: a view can be drawn
/// after the moment it counts down to, and `Date.now...date` with the bounds
/// the wrong way round is a fatal error, not an empty range.
private func countdown(to date: Date) -> some View {
  let now = Date.now
  return Text(timerInterval: now...max(date, now), countsDown: true)
    .monospacedDigit()
}

/// The countdown's font, bundled with the widget: Inter Bold, a close and open
/// -licensed match for San Francisco, with the digits at equal widths and both
/// separators the system timer might print, ":" and ".", drawn as an "h" and a
/// space. `scripts/build-countdown-font.py` builds it. Everything in the number
/// is drawn from this one font, so what is measured is what is drawn; a fallback
/// to the system font for the digits drew a lighter weight than the one measured
/// on a real Lock Screen, and clipped the last digit.
private enum CountdownFont {
  static let name = "OtaMapsCountdown-Bold"

  /// Registers the font once, the first time it is wanted. The widget's
  /// bundle is `Bundle.main` inside the extension.
  private static let registered: Bool = {
    guard let url = Bundle.main.url(forResource: name, withExtension: "ttf") else {
      return false
    }
    return CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil)
  }()

  /// Where the harness that renders previews, which has no widget bundle, puts it.
  static var overrideURL: URL?

  static func uiFont(size: CGFloat) -> UIFont? {
    if let overrideURL, !registeredOverride {
      registeredOverride = CTFontManagerRegisterFontsForURL(overrideURL as CFURL, .process, nil)
    }
    _ = registered
    return UIFont(name: name, size: size)
  }
  private static var registeredOverride = false
}

/// The width of `text` in the countdown's font: bold, rounded, with digits of
/// equal width, so a figure takes the same space whatever it says.
private func countdownTextWidth(_ text: String, size: CGFloat) -> CGFloat {
  let base = UIFont.monospacedDigitSystemFont(ofSize: size, weight: .bold)
  let font = base.fontDescriptor.withDesign(.rounded).map { UIFont(descriptor: $0, size: size) } ?? base
  return (text as NSString).size(withAttributes: [.font: font]).width
}

/// The time left as hours and minutes, "1h 35min", ticking on its own, with no
/// seconds. The system timer prints its fields as "1:35:20" — or "35:20" under
/// an hour, with no hour field at all — and in the bundled font the ":" is an
/// "h", so it reads "1h 35h20" or "35h20". The text is given a frame of exactly
/// that width and right-aligned in it, and a window over its left part, wide
/// enough for two hour digits, the "h" and two minute digits, leaves the
/// "h20" seconds out of sight. A plain "min" follows. Under an hour there is no
/// hour field to show, so nothing stands before the minutes. Falls back to
/// total minutes if the font is missing.
private struct HoursMinutesLeft: View {
  let end: Date
  let size: CGFloat

  var body: some View {
    let now = Date.now
    if let font = CountdownFont.uiFont(size: size) {
      let window = (("00:00" as NSString).size(withAttributes: [.font: font])).width
      let tail = ((":00" as NSString).size(withAttributes: [.font: font])).width
      HStack(alignment: .firstTextBaseline, spacing: 3) {
        Text(timerInterval: now...max(end, now), countsDown: true)
          .font(.custom(CountdownFont.name, fixedSize: size))
          // The timer's separators follow the phone's language; this pins them
          // to ":", which the font draws as "h". It draws "." the same way, for
          // the case where the Lock Screen does not honour this.
          .environment(\.locale, Locale(identifier: "en_US_POSIX"))
          .lineLimit(1)
          .multilineTextAlignment(.trailing)
          .frame(width: window + tail, alignment: .trailing)
          .frame(width: window, alignment: .leading)
          .clipped()
        Text("min")
          .font(.system(size: size * 0.55, weight: .semibold))
          .lineLimit(1)
          .fixedSize()
      }
      // As wide as its parts and no less, so a long line beside it, like the
      // refresh hint, cannot squeeze it and wrap the "min" onto a second line.
      .fixedSize(horizontal: true, vertical: false)
    } else {
      MinutesLeft(end: end, size: size)
    }
  }
}

/// The time left in whole minutes, "95 min", ticking on its own, with no
/// seconds. iOS only offers a self-updating countdown as the system's own text,
/// which ends in ":SS"; that tail is always the same width. The text is given a
/// frame of exactly "000:00" and right-aligned in it, so its digits end where
/// the tail begins whatever the figure is, and a window over the left part of
/// that frame, as wide as three digits, leaves the tail out of sight. A plain
/// "min" follows. Three digits is up to 999 minutes. Hours are not split off:
/// nothing in a Live Activity can change by itself at the hour mark, so
/// "1 h 35 min" would be wrong within the hour.
private struct MinutesLeft: View {
  let end: Date
  let size: CGFloat

  var body: some View {
    let now = Date.now
    let digits = countdownTextWidth("000", size: size)
    let tail = countdownTextWidth(":00", size: size)
    HStack(alignment: .firstTextBaseline, spacing: 3) {
      Text(timerInterval: now...max(end, now), countsDown: true, showsHours: false)
        .monospacedDigit()
        .lineLimit(1)
        // The timer text sets its digits from the leading edge unless told
        // otherwise; this is what puts them against the tail.
        .multilineTextAlignment(.trailing)
        .frame(width: digits + tail, alignment: .trailing)
        .frame(width: digits, alignment: .leading)
        .clipped()
      Text("min")
        .font(.system(size: size * 0.55, weight: .semibold, design: .rounded))
    }
    .font(.system(size: size, weight: .bold, design: .rounded))
  }
}

/// How far through the current lesson it is, ticking on its own like the
/// countdown. Left out when the app did not send a start time, or the lesson
/// is already over.
private struct LessonProgress: View {
  let start: Date?
  let end: Date?

  var body: some View {
    if let start, let end, end > start, end > Date.now {
      ProgressView(timerInterval: start...end, countsDown: false) {
        EmptyView()
      } currentValueLabel: {
        EmptyView()
      }
      .progressViewStyle(.linear)
      .tint(accent)
    }
  }
}

/// "NYT" — marks the lesson that is under way, as opposed to the free period
/// the card shows before and between lessons.
private struct NowBadge: View {
  var body: some View {
    Text("NYT")
      .font(.system(size: 10, weight: .heavy, design: .rounded))
      .tracking(0.6)
      .foregroundStyle(.white)
      .padding(.horizontal, 6)
      .padding(.vertical, 2)
      .background(accent, in: Capsule())
  }
}

/// The room, when there is one.
private struct RoomLabel: View {
  let room: String

  var body: some View {
    if !room.isEmpty {
      Text(room)
        .font(.subheadline)
        .foregroundStyle(.secondary)
        .lineLimit(1)
    }
  }
}

/// What follows, on a soft panel of its own so it reads as secondary to the
/// lesson above it.
private struct NextRow: View {
  let title: String
  let room: String
  let start: Date?

  /// The room's number, or the name of a room known by name. The app sends
  /// "2313 · Kemia"; there is only space for the first part here.
  private var badge: String {
    room.components(separatedBy: " · ").first ?? room
  }

  var body: some View {
    HStack(spacing: 8) {
      Image(systemName: "arrow.turn.down.right")
        .font(.caption.weight(.bold))
        .foregroundStyle(accent)
      Text("Seuraavaksi")
        .foregroundStyle(.secondary)
      // "MAA12.05 (2313)". Two texts, so that a long title is what gets cut
      // and the room is kept whole.
      HStack(spacing: 4) {
        Text(title)
          .minimumScaleFactor(0.8)
        if !badge.isEmpty {
          Text("(\(badge))")
            .layoutPriority(1)
        }
      }
      .fontWeight(.semibold)
      .lineLimit(1)
      Spacer(minLength: 6)
      if let start {
        // The time is kept whole; a long title gives way first.
        Text(start, style: .time)
          .monospacedDigit()
          .fontWeight(.medium)
          .foregroundStyle(accent)
          .layoutPriority(1)
      }
    }
    .font(.footnote)
    .padding(.horizontal, 10)
    .padding(.vertical, 7)
    .background(Color.primary.opacity(0.07), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
  }
}

/// The big number on the right: time left in the lesson, or — in a free
/// period — time until the next one starts.
private struct CountdownBlock: View {
  let resolved: LessonActivityAttributes.ContentState.Resolved
  /// The Dynamic Island passes less.
  var fontSize: CGFloat = 30

  var body: some View {
    if let next = resolved.next, next.isLunch == true {
      // Lunch is what comes next, so that is what to count down to — even
      // when the lesson running now, or a longer block with lunch inside it,
      // ends later.
      block(date: next.startDate, caption: "lounaaseen")
    } else if let current = resolved.current {
      // During lunch this is the lunch time left.
      block(date: current.endDate, caption: "jäljellä")
    } else if let next = resolved.next {
      block(date: next.startDate, caption: "alkuun")
    }
  }

  private func block(date: Date, caption: String) -> some View {
    VStack(alignment: .trailing, spacing: 0) {
      HoursMinutesLeft(end: date, size: fontSize)
        .foregroundStyle(accent)
      Text(caption)
        .font(.caption2.weight(.medium))
        .foregroundStyle(.secondary)
    }
    // Exactly as wide as the countdown and its caption, no more: a box that
    // claimed a fixed share of the row left the title column, and the refresh
    // hint in its header, too little room.
    .fixedSize(horizontal: true, vertical: false)
    // Laid out before the title column, which gives way instead.
    .layoutPriority(2)
  }
}

private struct LessonActivityView: View {
  let state: LessonActivityAttributes.ContentState
  let dayLabel: String
  /// iOS has marked the content out of date: the app has not updated it since
  /// the boundary it was told to expect, and nothing will redraw it again.
  let isStale: Bool

  var body: some View {
    // Worked out here, at draw time, so a card iOS redraws after a lesson has
    // ended shows the lesson that followed it.
    let resolved = state.resolved(at: Date.now)
    let hasCurrent = resolved.current != nil

    // Kept under the 160pt a Lock Screen activity is allowed, which takes the
    // cap on the text size below: iOS cuts off whatever is taller.
    VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: .center, spacing: 12) {
        VStack(alignment: .leading, spacing: 2) {
          HStack(spacing: 6) {
            if hasCurrent { NowBadge() }
            if isStale && !resolved.dayOver {
              // Opening the app brings the card up to date. Not shown once the
              // day is over: nothing is left to refresh to.
              Label("Päivitä napauttamalla", systemImage: "arrow.clockwise")
                .font(.caption.weight(.semibold))
                .foregroundStyle(accent)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            } else {
              Text(dayLabel)
                .font(.caption.weight(.semibold))
                .foregroundStyle(.secondary)
            }
          }

          if let current = resolved.current {
            Text(current.title)
              .font(.title3.weight(.bold))
              .lineLimit(1)
              .minimumScaleFactor(0.8)
            RoomLabel(room: current.room)
          } else {
            Text(resolved.dayOver ? "Koulupäivä päättyi" : "Ei tuntia nyt")
              .font(.title3.weight(.bold))
              .foregroundStyle(.secondary)
          }
        }
        // First call on the row's width, so the title keeps what it needs and
        // the countdown takes the rest, instead of the two splitting it evenly.
        .layoutPriority(1)

        Spacer(minLength: 0)

        CountdownBlock(resolved: resolved)
      }

      if let current = resolved.current {
        LessonProgress(start: current.startDate, end: current.endDate)
      }

      if let next = resolved.next {
        NextRow(title: next.title, room: next.room, start: next.startDate)
      }
    }
    // Held to the card's width before the padding goes on, so nothing inside
    // can be wider than the space the padding leaves.
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, 20)
    .padding(.vertical, 14)
    .dynamicTypeSize(...DynamicTypeSize.xLarge)
  }
}

struct LessonActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: LessonActivityAttributes.self) { context in
      // Dark when the app says so, and when it has not said anything — an older
      // app's update — as that is how the card has always looked.
      let dark = context.state.isDark ?? true
      LessonActivityView(
        state: context.state, dayLabel: context.attributes.dayLabel, isStale: context.isStale)
        // Set here so `.primary`, `.secondary` and the panel tint inside all
        // follow the appearance chosen, not whatever iOS reports.
        .environment(\.colorScheme, dark ? .dark : .light)
        .activityBackgroundTint(dark ? cardBackgroundDark : cardBackgroundLight)
        .activitySystemActionForegroundColor(accent)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          let resolved = context.state.resolved(at: Date.now)
          VStack(alignment: .leading, spacing: 2) {
            Text(resolved.current?.title ?? (resolved.dayOver ? "Päivä päättyi" : "Ei tuntia"))
              .font(.headline.weight(.bold))
              .lineLimit(1)
            RoomLabel(room: resolved.current?.room ?? "")
          }
        }
        DynamicIslandExpandedRegion(.trailing) {
          CountdownBlock(resolved: context.state.resolved(at: Date.now), fontSize: 20)
        }
        DynamicIslandExpandedRegion(.bottom) {
          let resolved = context.state.resolved(at: Date.now)
          VStack(spacing: 8) {
            if let current = resolved.current {
              LessonProgress(start: current.startDate, end: current.endDate)
            }
            if let next = resolved.next {
              NextRow(title: next.title, room: next.room, start: next.startDate)
            }
          }
        }
      } compactLeading: {
        Image(systemName: "graduationcap.fill")
          .foregroundStyle(accent)
      } compactTrailing: {
        if let current = context.state.resolved(at: Date.now).current {
          countdown(to: current.endDate)
            .frame(maxWidth: 44)
            .foregroundStyle(accent)
        }
      } minimal: {
        Image(systemName: "graduationcap.fill")
          .foregroundStyle(accent)
      }
      .keylineTint(accent)
    }
  }
}

@main
struct LessonActivityBundle: WidgetBundle {
  var body: some Widget {
    LessonActivity()
    // The Home Screen widgets live in this extension too: they share its
    // bundle, its fonts and the App Group the app writes to.
    TimetableWidget()
    LunchWidget()
  }
}
