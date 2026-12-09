import { View } from "react-native";
import { makeStyles } from "../a11y/preferences";
import { Text } from "./Text";
import { radius, spacing } from "../theme";

/**
 * A plain bar chart: one labelled row per value, each bar as long as its
 * share of the largest. Every row reads aloud as "label: value", so the
 * numbers are never only in the picture.
 */

const useStyles = makeStyles((t) => ({
  row: { gap: 4 },
  top: { flexDirection: "row", justifyContent: "space-between", gap: spacing.sm },
  label: { flex: 1, fontSize: t.type.small, color: t.colours.ink },
  value: { fontSize: t.type.small, fontWeight: "700", color: t.colours.heading },
  track: { height: 10, borderRadius: radius.pill, backgroundColor: t.colours.surfacePressed, overflow: "hidden" },
  fill: { height: 10, borderRadius: radius.pill },
}));

export function Bars({ rows, colour }: { rows: { label: string; amount: number; display?: string }[]; colour?: string }) {
  const styles = useStyles();
  const max = Math.max(1, ...rows.map((r) => r.amount));
  return (
    <View style={{ gap: spacing.md }}>
      {rows.map((r) => (
        <View key={r.label} style={styles.row} accessible accessibilityLabel={`${r.label}: ${r.display ?? r.amount}`}>
          <View style={styles.top}>
            <Text style={styles.label}>{r.label}</Text>
            <Text style={styles.value}>{r.display ?? String(r.amount)}</Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.round((r.amount / max) * 100)}%`, backgroundColor: colour ?? "#2E3192" }]} />
          </View>
        </View>
      ))}
    </View>
  );
}
