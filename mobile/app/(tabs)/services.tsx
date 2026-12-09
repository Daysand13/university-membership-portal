import { useState } from "react";
import { ScrollView, TextInput, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../src/auth/AuthContext";
import { makeStyles, useTheme } from "../../src/a11y/preferences";
import { ReadableScreen, useSpeakable } from "../../src/a11y/reading";
import { describeControl } from "../../src/a11y/speech-words";
import { groupedServicesFor, hrefFor, searchServices, type Service } from "../../src/services/catalog";
import { ListGroup, ListRow, SectionHeader, Tile, TileGrid, tileWidth, Touchable, useColumns, type IconName } from "../../src/ui/kit";
import { Empty, Loading } from "../../src/ui/components";
import { Text } from "../../src/ui/Text";
import { radius, spacing } from "../../src/theme";

/**
 * Everything the association offers this person, in one place.
 *
 * Grouped as tiles by what it's for, with a search over names, descriptions
 * and the other words people use ("momo", "resume", "transcript"). Every
 * tile opens one of the app's own screens. The same search also looks
 * through what the association has published - news, events, the library
 * - one tap further.
 */

type InputInstance = React.ComponentRef<typeof TextInput>;

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colours.background },
  body: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  intro: { fontSize: t.type.body, color: t.colours.muted, lineHeight: t.type.body * 1.5 },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: t.colours.surface,
    borderRadius: radius.pill,
    borderWidth: t.highContrast ? 2 : 1.5,
    borderColor: t.colours.lineStrong,
    paddingHorizontal: spacing.lg,
    minHeight: 52,
    ...t.shadow.card,
  },
  searchInput: { flex: 1, fontSize: t.type.body, color: t.colours.ink, paddingVertical: spacing.md },
  clear: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  count: { fontSize: t.type.small, color: t.colours.muted, fontWeight: "600" },
  group: { gap: spacing.sm },
}));

function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const styles = useStyles();
  const { colours } = useTheme();
  const ref = useSpeakable<InputInstance>(describeControl({ kind: "textbox", name: "Search services", value }));
  return (
    <View style={styles.search}>
      <Ionicons name="search" size={20} color={colours.muted} accessibilityElementsHidden importantForAccessibility="no" />
      <TextInput
        ref={ref}
        value={value}
        onChangeText={onChange}
        placeholder="Search: dues, CV, mentor, letter…"
        placeholderTextColor={colours.placeholder}
        accessibilityLabel="Search services"
        returnKeyType="search"
        autoCorrect={false}
        style={styles.searchInput}
      />
      {value ? (
        <Touchable label="Clear the search" onPress={() => onChange("")} style={styles.clear}>
          <Ionicons name="close-circle" size={22} color={colours.muted} accessibilityElementsHidden importantForAccessibility="no" />
        </Touchable>
      ) : null}
    </View>
  );
}

function open(service: Service) {
  router.push(hrefFor(service) as never);
}

export default function ServicesScreen() {
  const styles = useStyles();
  const { identity } = useAuth();
  const [query, setQuery] = useState("");
  const columns = useColumns(3);

  if (!identity) {
    return (
      <ReadableScreen>
        <View style={styles.screen}>
          <Loading what="services" />
        </View>
      </ReadableScreen>
    );
  }

  const searching = query.trim().length > 0;
  const results = searching ? searchServices(identity.audience, query) : [];
  const groups = groupedServicesFor(identity.audience);

  return (
    <ReadableScreen>
      <ScrollView style={styles.screen} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}>Everything the association offers you, in one place.</Text>
        <SearchBox value={query} onChange={setQuery} />

        {searching ? (
          <>
            <Text accessibilityRole="alert" style={styles.count}>
              {results.length === 0 ? "No services match." : `${results.length} ${results.length === 1 ? "service matches" : "services match"}.`}
            </Text>
            <ListGroup>
              <ListRow
                icon="search"
                tone="teal"
                title={`Search news, events and documents for "${query.trim()}"`}
                subtitle={identity.audience === "PATRON" ? "And your patrons' portal" : undefined}
                onPress={() => router.push({ pathname: "/search", params: { q: query.trim() } } as never)}
              />
            </ListGroup>
            {results.length === 0 ? (
              <Empty title="No services match" description="Try another word, such as dues, CV, mentor or letter." />
            ) : (
              <ListGroup>
                {results.map((service) => (
                  <ListRow
                    key={service.id}
                    icon={service.icon as IconName}
                    tone={service.tone}
                    title={service.title}
                    subtitle={service.description}
                    onPress={() => open(service)}
                  />
                ))}
              </ListGroup>
            )}
          </>
        ) : (
          groups.map((group) => (
            <View key={group.id} style={styles.group}>
              <SectionHeader title={group.title} />
              <TileGrid>
                {group.services.map((service) => (
                  <Tile
                    key={service.id}
                    icon={service.icon as IconName}
                    tone={service.tone}
                    label={service.title}
                    description={service.description}
                    width={tileWidth(columns)}
                    onPress={() => open(service)}
                  />
                ))}
              </TileGrid>
            </View>
          ))
        )}
      </ScrollView>
    </ReadableScreen>
  );
}
