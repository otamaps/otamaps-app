import type { RowIcon } from "@/components/ui";
import type React from "react";
import { tint } from "@/constants/theme";

type IconProps = React.ComponentProps<typeof RowIcon>;

/**
 * Everything in Wilma besides the day's timetable, as the Wilma tab offers
 * it: in the "Wilma ⌄" dropdown at the leading end of the bar on iOS
 * (`WilmaMenu`), and on the `/wilma/more` page the bar's ⋮ button opens on
 * Android. One list, so the two cannot drift apart.
 */
export type WilmaSection = "Opinnot" | "Koulu";

/** The menu's groups, in order: your own studies first, then the school's. */
export const WILMA_SECTIONS: WilmaSection[] = ["Opinnot", "Koulu"];

export const WILMA_DESTINATIONS: {
  section: WilmaSection;
  path: string;
  title: string;
  ios: IconProps["ios"];
  android: IconProps["android"];
  /** The row tile's fill, on the Android page and in the iOS dropdown alike. */
  color: string;
}[] = [
  {
    section: "Opinnot",
    path: "/wilma/grades",
    title: "Arvosanat",
    ios: "checkmark.seal",
    android: "fact_check",
    color: tint.grades,
  },
  {
    section: "Opinnot",
    path: "/wilma/attendance",
    title: "Tuntimerkinnät",
    ios: "clock.badge.exclamationmark",
    android: "schedule",
    color: tint.attendance,
  },
  {
    section: "Opinnot",
    path: "/wilma/coursework",
    title: "Kurssit ja tehtävät",
    ios: "doc.text",
    android: "assignment",
    color: tint.coursework,
  },
  {
    section: "Opinnot",
    path: "/wilma/course-selections",
    title: "Kurssivalinnat",
    ios: "rectangle.grid.1x2",
    android: "view_week",
    color: tint.courseSelections,
  },
  {
    section: "Opinnot",
    path: "/wilma/past-exams",
    title: "Menneet kokeet",
    ios: "doc.text.magnifyingglass",
    android: "quiz",
    color: tint.exams,
  },
  {
    section: "Koulu",
    path: "/wilma/news",
    title: "Tiedotteet",
    ios: "megaphone",
    android: "campaign",
    color: tint.news,
  },
  {
    section: "Koulu",
    path: "/wilma/teachers",
    title: "Opettajat ja henkilökunta",
    ios: "person.2",
    android: "group",
    color: tint.people,
  },
  {
    section: "Koulu",
    path: "/wilma/rooms",
    title: "Tilojen lukujärjestykset",
    ios: "door.left.hand.open",
    android: "meeting_room",
    color: tint.rooms,
  },
];
