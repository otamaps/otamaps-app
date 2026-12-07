import {
  sheetChrome,
  sheetPalette,
  sheetShadow,
} from "@/components/sheets/sheetTheme";
import { useTheme } from "@/components/ui";
import { MaterialIcons } from "@expo/vector-icons";
import { BottomSheetModal, BottomSheetView } from "@gorhom/bottom-sheet";
import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from "react-native";
import { fonts } from "@/constants/typography";

export type DayPickerSheetRef = {
  /** Opens the sheet, showing the month that `iso` (`YYYY-MM-DD`) falls in. */
  present: (iso: string) => void;
  close: () => void;
};

type DayPickerSheetProps = {
  onSelectDay: (iso: string) => void;
  onDismiss?: () => void;
};

const WEEKDAY_HEADER_LABELS = ["Ma", "Ti", "Ke", "To", "Pe", "La", "Su"];
const MONTH_LABELS = [
  "Tammikuu",
  "Helmikuu",
  "Maaliskuu",
  "Huhtikuu",
  "Toukokuu",
  "Kesäkuu",
  "Heinäkuu",
  "Elokuu",
  "Syyskuu",
  "Lokakuu",
  "Marraskuu",
  "Joulukuu",
];

function localISO(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

/** ISO weekday of a month's 1st: 1 (Monday) through 7 (Sunday). */
function isoWeekdayOfFirst(year: number, month: number): number {
  const weekday = new Date(year, month, 1).getDay();
  return weekday === 0 ? 7 : weekday;
}

/**
 * A bottom sheet showing a month calendar, letting the user pick any weekday
 * to jump the schedule screen to. Weekend cells are shown but not
 * selectable, since the schedule only ever displays Monday–Friday.
 */
const DayPickerSheet = forwardRef<DayPickerSheetRef, DayPickerSheetProps>(
  ({ onSelectDay, onDismiss }, ref) => {
    const sheetRef = useRef<BottomSheetModal>(null);
    const isDark = useColorScheme() === "dark";
    const { surface } = sheetPalette(isDark);
    const { accent } = useTheme();

    const todayISO = useMemo(() => {
      const d = new Date();
      return localISO(d.getFullYear(), d.getMonth(), d.getDate());
    }, []);

    const [selectedDay, setSelectedDay] = useState(todayISO);
    const [visibleYear, setVisibleYear] = useState(() =>
      Number(todayISO.slice(0, 4)),
    );
    const [visibleMonth, setVisibleMonth] = useState(
      () => Number(todayISO.slice(5, 7)) - 1,
    );

    // A fixed snap point sized for the (always 6-row) grid, with dynamic
    // sizing off — otherwise the sheet measures its content and resizes
    // itself, which is exactly the up/down jump this is meant to avoid.
    const snapPoints = useMemo(() => ["68%"], []);

    useImperativeHandle(ref, () => ({
      present: (iso: string) => {
        setSelectedDay(iso);
        const [y, m] = iso.split("-").map(Number);
        setVisibleYear(y);
        setVisibleMonth(m - 1);
        sheetRef.current?.present();
      },
      close: () => sheetRef.current?.close(),
    }));

    const goToMonth = useCallback((delta: number) => {
      setVisibleMonth((month) => {
        const total = month + delta;
        const wrapped = ((total % 12) + 12) % 12;
        if (total < 0 || total > 11) {
          setVisibleYear((year) => year + Math.floor(total / 12));
        }
        return wrapped;
      });
    }, []);

    const isViewingCurrentMonth =
      visibleYear === Number(todayISO.slice(0, 4)) &&
      visibleMonth === Number(todayISO.slice(5, 7)) - 1;

    const goToToday = useCallback(() => {
      setVisibleYear(Number(todayISO.slice(0, 4)));
      setVisibleMonth(Number(todayISO.slice(5, 7)) - 1);
    }, [todayISO]);

    // Always 6 rows (42 cells), padded with blanks — a 5-week month would
    // otherwise render a shorter grid than a 6-week one, making the sheet's
    // content (and its height) jump between months.
    const weeks = useMemo(() => {
      const totalDays = daysInMonth(visibleYear, visibleMonth);
      const leadingBlanks = isoWeekdayOfFirst(visibleYear, visibleMonth) - 1;
      const cells: (number | null)[] = [
        ...Array(leadingBlanks).fill(null),
        ...Array.from({ length: totalDays }, (_, i) => i + 1),
      ];
      while (cells.length < 42) cells.push(null);
      const rows: (number | null)[][] = [];
      for (let i = 0; i < cells.length; i += 7)
        rows.push(cells.slice(i, i + 7));
      return rows;
    }, [visibleYear, visibleMonth]);

    return (
      <BottomSheetModal
        ref={sheetRef}
        snapPoints={snapPoints}
        enableDynamicSizing={false}
        enablePanDownToClose
        onDismiss={onDismiss}
        style={sheetShadow}
        {...sheetChrome(isDark)}
      >
        <BottomSheetView style={[styles.content, { backgroundColor: surface }]}>
          <View style={styles.monthNav}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: isViewingCurrentMonth }}
              onPress={goToToday}
              disabled={isViewingCurrentMonth}
              hitSlop={8}
              style={styles.todayBtn}
            >
              <Text
                style={[
                  styles.todayBtnText,
                  { color: accent },
                  isViewingCurrentMonth && styles.todayBtnTextDisabled,
                  isViewingCurrentMonth && isDark && { color: "#555" },
                ]}
              >
                Tänään
              </Text>
            </Pressable>
            <Text
              style={[styles.monthLabel, isDark && { color: "#fff" }]}
              numberOfLines={1}
            >
              {MONTH_LABELS[visibleMonth]} {visibleYear}
            </Text>
            <View style={styles.monthNavArrows}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Edellinen kuukausi"
                onPress={() => goToMonth(-1)}
                hitSlop={12}
                style={styles.monthNavBtn}
              >
                <MaterialIcons
                  name="chevron-left"
                  size={26}
                  color={accent}
                />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Seuraava kuukausi"
                onPress={() => goToMonth(1)}
                hitSlop={12}
                style={styles.monthNavBtn}
              >
                <MaterialIcons
                  name="chevron-right"
                  size={26}
                  color={accent}
                />
              </Pressable>
            </View>
          </View>

          <View style={styles.weekdayRow}>
            {WEEKDAY_HEADER_LABELS.map((label, i) => (
              <Text
                key={label}
                style={[
                  styles.weekdayLabel,
                  isDark && { color: "#888" },
                  i >= 5 && styles.weekendLabel,
                  i >= 5 && isDark && { color: "#555" },
                ]}
              >
                {label}
              </Text>
            ))}
          </View>

          {weeks.map((row, rowIndex) => (
            <View key={rowIndex} style={styles.weekRow}>
              {row.map((day, colIndex) => {
                if (day === null) {
                  return <View key={colIndex} style={styles.dayCell} />;
                }
                const iso = localISO(visibleYear, visibleMonth, day);
                const isWeekend = colIndex >= 5;
                const isSelected = iso === selectedDay;
                const isToday = iso === todayISO;
                return (
                  <Pressable
                    key={colIndex}
                    accessibilityRole="button"
                    accessibilityLabel={`${day}.${visibleMonth + 1}.${visibleYear}`}
                    accessibilityState={{
                      selected: isSelected,
                      disabled: isWeekend,
                    }}
                    disabled={isWeekend}
                    onPress={() => {
                      setSelectedDay(iso);
                      onSelectDay(iso);
                      sheetRef.current?.close();
                    }}
                    style={styles.dayCell}
                  >
                    <View
                      style={[
                        styles.dayCellInner,
                        isToday && !isSelected && styles.dayCellInnerToday,
                        isToday &&
                          !isSelected &&
                          { borderColor: accent },
                        isSelected && [
                          styles.dayCellInnerSelected,
                          { backgroundColor: accent },
                        ],
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayCellText,
                          isDark && { color: "#fff" },
                          isWeekend && styles.dayCellTextWeekend,
                          isWeekend && isDark && { color: "#555" },
                          isToday &&
                            !isSelected && {
                              color: accent,
                              ...fonts.semiBold,
                            },
                          isSelected && styles.dayCellTextSelected,
                        ]}
                      >
                        {day}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </BottomSheetView>
      </BottomSheetModal>
    );
  },
);

const styles = StyleSheet.create({
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 24,
  },
  monthNav: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },
  monthNavBtn: { padding: 4 },
  monthNavArrows: { flexDirection: "row" },
  todayBtn: { paddingVertical: 4, paddingRight: 4 },
  todayBtnText: {
    ...fonts.semiBold,
    fontSize: 13,
  },
  todayBtnTextDisabled: { color: "#c2c8d0" },
  monthLabel: {
    flex: 1,
    textAlign: "center",
    ...fonts.semiBold,
    fontSize: 17,
    color: "#222",
  },
  weekdayRow: { flexDirection: "row", marginBottom: 6 },
  weekdayLabel: {
    flex: 1,
    textAlign: "center",
    ...fonts.medium,
    fontSize: 12,
    color: "#888",
  },
  weekendLabel: { color: "#c2c8d0" },
  weekRow: { flexDirection: "row" },
  dayCell: {
    flex: 1,
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  dayCellInner: {
    width: "78%",
    aspectRatio: 1,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  dayCellInnerToday: {
    borderWidth: 1.5,
    borderColor: "#3478F5",
  },
  dayCellInnerSelected: {
    shadowColor: "#3478F5",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4,
  },
  dayCellText: {
    ...fonts.medium,
    fontSize: 15,
    color: "#222",
  },
  dayCellTextWeekend: { color: "#c2c8d0" },
  dayCellTextSelected: { color: "#fff", ...fonts.semiBold },
});

DayPickerSheet.displayName = "DayPickerSheet";

export default DayPickerSheet;
