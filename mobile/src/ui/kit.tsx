import { useState, type ReactNode } from "react";
import { Image, Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { makeStyles, useTheme } from "../a11y/preferences";
import { SpokenFor, useSpeakable } from "../a11y/reading";
import { describeControl } from "../a11y/speech-words";
import type { Palette } from "../theme";
import { radius, spacing } from "../theme";
import { Text } from "./Text";

/**
 * The pieces the dashboard is built from: coloured icon bubbles, feature
 * tiles, list rows, section headings with a "See all", the hero card.
 *
 * The same rules as components.tsx: every icon sits beside its words and is
 * hidden from TalkBack; every control says what it is and does; nothing is
 * smaller than 48dp; and the grids drop to fewer columns as the text grows,
 * so a label is never squeezed into a sliver.
 */

export type IconName = React.ComponentProps<typeof Ionicons>["name"];
export type Tone = "blue" | "green" | "purple" | "orange" | "teal" | "rose";

type ViewInstance = React.ComponentRef<typeof View>;

const TONE_KEYS: Record<Tone, [keyof Palette, keyof Palette]> = {
  blue: ["tileBlue", "tileBlueBg"],
  green: ["tileGreen", "tileGreenBg"],
  purple: ["tilePurple", "tilePurpleBg"],
  orange: ["tileOrange", "tileOrangeBg"],
  teal: ["tileTeal", "tileTealBg"],
  rose: ["tileRose", "tileRoseBg"],
};

export function useToneColours(tone: Tone): { fg: string; bg: string } {
  const { colours } = useTheme();
  const [fg, bg] = TONE_KEYS[tone];
  return { fg: colours[fg] as string, bg: colours[bg] as string };
}

/** How many tiles fit across, given the text size somebody chose. */
export function useColumns(standard: number): number {
  const { textSize } = useTheme();
  if (textSize === "larger") return Math.max(2, standard - 2);
  if (textSize === "large") return Math.max(2, standard - 1);
  return standard;
}

const useStyles = makeStyles((t) => ({
  bubble: { alignItems: "center", justifyContent: "center" },
  tile: {
    backgroundColor: t.colours.surface,
    borderRadius: radius.lg,
    borderWidth: t.border,
    borderColor: t.colours.line,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    alignItems: "center",
    gap: spacing.sm,
    // Room for a two-line label, so a row of tiles lines up.
    minHeight: 116,
    ...t.shadow.card,
  },
  tilePressed: { backgroundColor: t.colours.surfacePressed, transform: [{ scale: 0.97 }] },
  tileLabel: {
    fontSize: t.type.small,
    fontWeight: "700",
    color: t.colours.ink,
    textAlign: "center",
    lineHeight: t.type.small * 1.3,
  },
  tileBadge: {
    position: "absolute",
    top: spacing.sm,
    right: spacing.sm,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: t.colours.danger,
    alignItems: "center",
    justifyContent: "center",
  },
  tileBadgeText: { color: t.dark ? "#1A0705" : t.colours.white, fontSize: t.type.tiny, fontWeight: "800" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: t.colours.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 64,
  },
  rowPressed: { backgroundColor: t.colours.surfacePressed },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: t.type.body, fontWeight: "700", color: t.colours.ink, lineHeight: t.type.body * 1.35 },
  rowSubtitle: { fontSize: t.type.small, color: t.colours.muted, lineHeight: t.type.small * 1.45 },
  group: {
    backgroundColor: t.colours.surface,
    borderRadius: radius.lg,
    borderWidth: t.border,
    borderColor: t.colours.line,
    overflow: "hidden",
    ...t.shadow.card,
  },
  divider: { height: t.border, backgroundColor: t.colours.line, marginLeft: spacing.lg + 44 + spacing.md },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md, marginTop: spacing.md },
  sectionTitle: { flex: 1, fontSize: t.type.subheading + 1, fontWeight: "800", color: t.colours.heading, lineHeight: (t.type.subheading + 1) * 1.3 },
  seeAll: { minHeight: 48, justifyContent: "center", paddingHorizontal: spacing.sm },
  seeAllText: { fontSize: t.type.small, fontWeight: "700", color: t.colours.accentText },
  hero: { borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md, overflow: "hidden" },
  heroRing: {
    position: "absolute",
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 28,
    borderColor: "rgba(242, 193, 78, 0.16)",
    right: -70,
    top: -80,
  },
  avatar: { alignItems: "center", justifyContent: "center" },
  avatarText: { fontWeight: "800" },
  date: {
    width: 56,
    borderRadius: radius.md,
    overflow: "hidden",
    alignItems: "center",
    borderWidth: t.border,
    borderColor: t.colours.line,
    backgroundColor: t.colours.surface,
  },
  dateMonth: {
    alignSelf: "stretch",
    textAlign: "center",
    backgroundColor: t.colours.button,
    color: t.colours.onButton,
    fontSize: t.type.tiny,
    fontWeight: "800",
    paddingVertical: 2,
    textTransform: "uppercase",
  },
  dateDay: { fontSize: t.type.heading, fontWeight: "800", color: t.colours.heading, paddingVertical: 4 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  pillText: { fontSize: t.type.tiny + 1, fontWeight: "800" },
}));

/**
 * Anything tappable that isn't a Button, a Tile or a ListRow: says itself
 * as a button, by its label, to TalkBack and to Read Aloud, and the words
 * inside it are not read a second time.
 */
export function Touchable({
  label,
  hint,
  onPress,
  style,
  hitSlop,
  children,
}: {
  label: string;
  hint?: string;
  onPress: () => void;
  style?: React.ComponentProps<typeof Pressable>["style"];
  hitSlop?: number;
  children: ReactNode;
}) {
  const ref = useSpeakable<ViewInstance>(describeControl({ kind: "button", name: label }));
  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      hitSlop={hitSlop}
      style={style}
    >
      <SpokenFor>{children}</SpokenFor>
    </Pressable>
  );
}

/** An icon on its coloured circle. Decoration: always beside its words. */
export function IconBubble({ name, tone, size = 44 }: { name: IconName; tone: Tone; size?: number }) {
  const styles = useStyles();
  const { fg, bg } = useToneColours(tone);
  return (
    <View
      style={[styles.bubble, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Ionicons name={name} size={Math.round(size * 0.5)} color={fg} />
    </View>
  );
}

/** A square feature tile in a grid: icon, short label, optional count. */
export function Tile({
  icon,
  tone,
  label,
  description,
  count,
  onPress,
  width,
}: {
  icon: IconName;
  tone: Tone;
  label: string;
  /** Said to TalkBack after the label; not shown. */
  description?: string;
  /** A number to draw attention to, such as unread messages. */
  count?: number;
  onPress: () => void;
  width: `${number}%`;
}) {
  const styles = useStyles();
  const spoken = [label, count ? `${count} new` : null, description].filter(Boolean).join(". ");
  const ref = useSpeakable<ViewInstance>(describeControl({ kind: "button", name: spoken }));
  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      style={({ pressed }) => [styles.tile, { width }, pressed && styles.tilePressed]}
    >
      <SpokenFor>
        <IconBubble name={icon} tone={tone} />
        {/* A long word ("Announcements") hyphenates rather than splitting at any letter. */}
        <Text style={styles.tileLabel} android_hyphenationFrequency="normal" textBreakStrategy="balanced">
          {label}
        </Text>
        {count ? (
          <View style={styles.tileBadge}>
            <Text style={styles.tileBadgeText}>{count > 99 ? "99+" : count}</Text>
          </View>
        ) : null}
      </SpokenFor>
    </Pressable>
  );
}

/** Lays tiles out in rows; give each tile the width tileWidth(columns) returns. */
export function TileGrid({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.grid}>{children}</View>;
}

/** The width each tile takes in a grid of `columns`, allowing for the gaps. */
export function tileWidth(columns: number): `${number}%` {
  // 8dp gaps; a few percent spare keeps wrapping reliable on every screen width.
  return `${Math.floor((100 - (columns - 1) * 3) / columns)}%`;
}

/** A row in a grouped list: icon, title, subtitle, chevron. */
export function ListRow({
  icon,
  tone = "blue",
  leading,
  title,
  subtitle,
  onPress,
  trailing,
  accessibilityHint,
}: {
  icon?: IconName;
  tone?: Tone;
  /** Instead of an icon: a date leaf, a picture. Decoration, like the icon. */
  leading?: ReactNode;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  trailing?: ReactNode;
  accessibilityHint?: string;
}) {
  const styles = useStyles();
  const { colours } = useTheme();
  const spoken = [title, subtitle].filter(Boolean).join(". ");
  const ref = useSpeakable<ViewInstance>(onPress ? describeControl({ kind: "button", name: spoken }) : null);
  const body = (
    <>
      {leading ?? (icon && <IconBubble name={icon} tone={tone} size={44} />)}
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      {trailing}
      {onPress && (
        <Ionicons name="chevron-forward" size={20} color={colours.muted} accessibilityElementsHidden importantForAccessibility="no" />
      )}
    </>
  );
  if (!onPress) return <View style={styles.row}>{body}</View>;
  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <SpokenFor>{body}</SpokenFor>
    </Pressable>
  );
}

/** A rounded group of ListRows with hairlines between them. */
export function ListGroup({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const items = (Array.isArray(children) ? children : [children]).flat().filter(Boolean);
  return (
    <View style={styles.group}>
      {items.map((child, i) => (
        <View key={i}>
          {i > 0 && <View style={styles.divider} />}
          {child}
        </View>
      ))}
    </View>
  );
}

/** A section's title, a heading for TalkBack, with an optional "See all". */
export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const styles = useStyles();
  const ref = useSpeakable<ViewInstance>(action && onAction ? describeControl({ kind: "button", name: `${action}: ${title}` }) : null);
  return (
    <View style={styles.sectionRow}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      {action && onAction && (
        <Pressable
          ref={ref}
          onPress={onAction}
          accessibilityRole="button"
          accessibilityLabel={`${action}: ${title}`}
          hitSlop={8}
          style={styles.seeAll}
        >
          <Text style={styles.seeAllText}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** The association's navy card with a gold ring - for the one thing at the top of a screen. */
export function HeroCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const { colours } = useTheme();
  return (
    <LinearGradient colors={[colours.headerFrom, colours.headerTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, style]}>
      <View style={styles.heroRing} accessibilityElementsHidden importantForAccessibility="no" pointerEvents="none" />
      {children}
    </LinearGradient>
  );
}

/**
 * A person's photo in a circle, or their initials when there is no photo
 * or it won't load. Decoration: the name is always written beside it, so
 * it is hidden from TalkBack and Read Aloud.
 */
export function Avatar({
  name,
  photoUrl,
  size = 48,
  onDark = false,
}: {
  name: string;
  photoUrl?: string | null;
  size?: number;
  onDark?: boolean;
}) {
  const styles = useStyles();
  const { colours } = useTheme();
  const [failed, setFailed] = useState(false);
  const initials = name
    .replace(/^(dr|mr|mrs|ms|prof|rev|hon)\.?\s+/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  const ring = onDark ? colours.gold : colours.line;
  const circle = { width: size, height: size, borderRadius: size / 2 };

  if (photoUrl && !failed) {
    return (
      <View
        style={[circle, styles.avatar, { borderWidth: onDark ? 2 : 1, borderColor: ring, backgroundColor: colours.surfacePressed }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Image
          source={{ uri: photoUrl }}
          style={{ width: size - (onDark ? 4 : 2), height: size - (onDark ? 4 : 2), borderRadius: size / 2 }}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
      </View>
    );
  }
  return (
    <View
      style={[styles.avatar, circle, { backgroundColor: onDark ? colours.gold : colours.tileBlueBg }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={[styles.avatarText, { fontSize: size * 0.38, color: onDark ? colours.onGold : colours.tileBlue }]}>{initials || "A"}</Text>
    </View>
  );
}

const monthFormat = new Intl.DateTimeFormat("en-GH", { month: "short" });
const dayFormat = new Intl.DateTimeFormat("en-GH", { day: "numeric" });

/** A calendar leaf: month on top, day below. Decoration beside the written date. */
export function DateBlock({ date }: { date: Date }) {
  const styles = useStyles();
  return (
    <View style={styles.date} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={styles.dateMonth}>{monthFormat.format(date)}</Text>
      <Text style={styles.dateDay}>{dayFormat.format(date)}</Text>
    </View>
  );
}

/** A short status in a coloured pill, with an icon. The words carry the meaning. */
export function StatusPill({ label, tone, icon }: { label: string; tone: "good" | "warn" | "gold"; icon?: IconName }) {
  const styles = useStyles();
  const { colours } = useTheme();
  const bg = tone === "good" ? colours.successBg : tone === "warn" ? colours.warningBg : colours.gold;
  const fg = tone === "good" ? colours.success : tone === "warn" ? colours.warning : colours.onGold;
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {icon && <Ionicons name={icon} size={14} color={fg} accessibilityElementsHidden importantForAccessibility="no" />}
      <Text style={[styles.pillText, { color: fg }]}>{label}</Text>
    </View>
  );
}

const usePersonStyles = makeStyles((t) => ({
  person: {
    backgroundColor: t.colours.surface,
    borderRadius: radius.lg,
    borderWidth: t.border,
    borderColor: t.colours.line,
    padding: spacing.md,
    alignItems: "center",
    gap: spacing.xs,
    ...t.shadow.card,
  },
  personPressed: { backgroundColor: t.colours.surfacePressed, transform: [{ scale: 0.97 }] },
  personName: {
    fontSize: t.type.body,
    fontWeight: "800",
    color: t.colours.heading,
    textAlign: "center",
    marginTop: spacing.xs,
    lineHeight: t.type.body * 1.3,
  },
  personRole: {
    fontSize: t.type.small,
    fontWeight: "600",
    color: t.colours.accentText,
    textAlign: "center",
    lineHeight: t.type.small * 1.35,
  },
}));

/** A person with their photo, name and office: an executive, a patron. */
export function PersonTile({
  name,
  role,
  photoUrl,
  width,
  onPress,
}: {
  name: string;
  role: string;
  photoUrl: string | null;
  width: `${number}%`;
  onPress?: () => void;
}) {
  const styles = usePersonStyles();
  const body = (
    <>
      <Avatar name={name} photoUrl={photoUrl} size={72} />
      <Text style={styles.personName} android_hyphenationFrequency="normal">
        {name}
      </Text>
      <Text style={styles.personRole}>{role}</Text>
    </>
  );
  if (!onPress) return <View style={[styles.person, { width }]}>{body}</View>;
  return (
    <Touchable label={`${name}, ${role}`} onPress={onPress} style={({ pressed }) => [styles.person, { width }, pressed && styles.personPressed]}>
      {body}
    </Touchable>
  );
}
