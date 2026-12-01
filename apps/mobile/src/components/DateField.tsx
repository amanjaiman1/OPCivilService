/*
 * A date box (the web's `<input type="date">` on the field glass). It shows
 * the day in the phone's own date format, as the browser's box does, and a
 * tap opens the phone's own date picker: Android's calendar dialog, or iOS's
 * calendar in a sheet. Days after `max` can't be picked.
 */
import { useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { CalendarDays } from "lucide-react-native";
import { fromISODate, toISODate } from "@/lib/utils";
import type { ISODate } from "@/lib/types";
import { field } from "~/design/materials";
import { paper, rgb } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { Material } from "./Material";
import { Sheet } from "./Sheet";
import { Text } from "./Text";

/** The day as the phone writes dates: 12/01/2026 or 01/12/2026. */
export function shortDate(iso: ISODate): string {
  return fromISODate(iso).toLocaleDateString(undefined, { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function DateField({ value, max, onChange, accessibilityLabel }: { value: ISODate; max?: ISODate; onChange: (d: ISODate) => void; accessibilityLabel: string }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const maximumDate = max ? fromISODate(max) : undefined;

  const pick = () => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: fromISODate(value),
        mode: "date",
        maximumDate,
        onChange: (event, d) => {
          if (event.type === "set" && d) onChange(toISODate(d));
        },
      });
    } else if (Platform.OS === "ios") setOpen(true);
  };

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityValue={{ text: shortDate(value) }} onPress={pick}>
        <Material spec={field(t, open)} radius={12} style={styles.box}>
          <Text size={14} leading={20 / 14} tabular>
            {shortDate(value)}
          </Text>
          <CalendarDays size={16} color={paper(t, 0.75)} strokeWidth={2} />
        </Material>
      </Pressable>
      {Platform.OS === "ios" ? (
        <Sheet open={open} onClose={() => setOpen(false)} accessibilityLabel={accessibilityLabel}>
          <View style={styles.calendar}>
            <DateTimePicker
              value={fromISODate(value)}
              mode="date"
              display="inline"
              maximumDate={maximumDate}
              accentColor={rgb(t, "--accent")}
              themeVariant={t.theme === "dark" ? "dark" : "light"}
              onChange={(event, d) => {
                if (event.type === "set" && d) {
                  onChange(toISODate(d));
                  setOpen(false);
                }
              }}
            />
          </View>
        </Sheet>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  // `field min-h-10 rounded-lg border px-2 py-1.5 text-sm`.
  // The browser's date box is about 146px wide on a phone.
  box: { minHeight: 40, minWidth: 146, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16, paddingHorizontal: 8, paddingVertical: 6 },
  calendar: { alignItems: "center" },
});
