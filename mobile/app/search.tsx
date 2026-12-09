import { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { api } from "../src/api/client";
import { useAuth } from "../src/auth/AuthContext";
import { Empty, Heading, Loading, Screen } from "../src/ui/components";
import { Text } from "../src/ui/Text";
import { TextField } from "../src/ui/form";
import { ListGroup, ListRow, SectionHeader } from "../src/ui/kit";
import { openFile } from "../src/services/files";
import type { EventSummary, NewsSummary } from "../src/api/types";

/**
 * Searching what the association has published - news, events, library
 * documents - and, for a patron, their portal too: graduates, documents
 * shared with patrons, campaigns and issues.
 */

type Results = { news: NewsSummary[]; events: EventSummary[]; documents: { id: string; title: string; description: string | null }[] };
type PatronResults = {
  alumni: { id: string; fullName: string; detail: string }[];
  documents: { id: string; title: string; detail: string }[];
  announcements: { id: string; subject: string; detail: string }[];
  campaigns: { id: string; title: string; detail: string }[];
  issues: { id: string; title: string; detail: string }[];
};

export default function SearchScreen() {
  const params = useLocalSearchParams<{ q?: string }>();
  const { identity } = useAuth();
  const patron = identity?.audience === "PATRON";
  const [query, setQuery] = useState(params.q ?? "");
  const [results, setResults] = useState<Results | null>(null);
  const [portal, setPortal] = useState<PatronResults | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      setPortal(null);
      return;
    }
    let live = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const [site, mine] = await Promise.all([
          api.get<Results>(`/search?q=${encodeURIComponent(q)}`),
          patron ? api.get<{ results: PatronResults | null }>(`/patron/search?q=${encodeURIComponent(q)}`) : Promise.resolve(null),
        ]);
        if (!live) return;
        setResults(site);
        setPortal(mine?.results ?? null);
      } catch {
        if (live) setResults({ news: [], events: [], documents: [] });
      } finally {
        if (live) setSearching(false);
      }
    }, 350);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query, patron]);

  const total =
    (results ? results.news.length + results.events.length + results.documents.length : 0) +
    (portal ? portal.alumni.length + portal.documents.length + portal.announcements.length + portal.campaigns.length + portal.issues.length : 0);

  return (
    <Screen scroll>
      <Heading>Search</Heading>
      <TextField label="Search for" value={query} onChange={setQuery} autoFocus returnKeyType="search" autoCorrect={false} hint="News, events and library documents." />
      {searching && <Loading what="results" />}
      {!searching && results && total === 0 && <Empty title="Nothing found" description="Try a different word." />}
      {!searching && results && total > 0 && (
        <Text accessibilityLiveRegion="polite" style={{ fontWeight: "600" }}>{`${total} ${total === 1 ? "result" : "results"}`}</Text>
      )}

      {results && results.news.length > 0 && (
        <>
          <SectionHeader title="News" />
          <ListGroup>
            {results.news.map((n) => (
              <ListRow key={n.id} icon="newspaper" tone="blue" title={n.title} subtitle={n.excerpt ?? undefined} onPress={() => router.push(`/news/${n.slug}`)} />
            ))}
          </ListGroup>
        </>
      )}
      {results && results.events.length > 0 && (
        <>
          <SectionHeader title="Events" />
          <ListGroup>
            {results.events.map((e) => (
              <ListRow key={e.id} icon="calendar" tone="rose" title={e.title} subtitle={e.venue} onPress={() => router.push(`/events/${e.slug}`)} />
            ))}
          </ListGroup>
        </>
      )}
      {results && results.documents.length > 0 && (
        <>
          <SectionHeader title="Library" />
          <ListGroup>
            {results.documents.map((d) => (
              <ListRow key={d.id} icon="document-text" tone="teal" title={d.title} subtitle={d.description ?? undefined} onPress={() => void openFile("library-document", d.id, d.title)} />
            ))}
          </ListGroup>
        </>
      )}

      {portal && (
        <>
          {portal.alumni.length > 0 && (
            <>
              <SectionHeader title="Graduates" />
              <ListGroup>
                {portal.alumni.map((a) => (
                  <ListRow key={a.id} icon="person" tone="purple" title={a.fullName} subtitle={a.detail} />
                ))}
              </ListGroup>
            </>
          )}
          {portal.documents.length > 0 && (
            <>
              <SectionHeader title="Patrons' documents" />
              <ListGroup>
                {portal.documents.map((d) => (
                  <ListRow key={d.id} icon="folder-open" tone="teal" title={d.title} subtitle={d.detail} onPress={() => void openFile("patron-document", d.id, d.title)} />
                ))}
              </ListGroup>
            </>
          )}
          {portal.announcements.length > 0 && (
            <>
              <SectionHeader title="Announcements" />
              <ListGroup>
                {portal.announcements.map((a) => (
                  <ListRow key={a.id} icon="megaphone" tone="rose" title={a.subject} subtitle={a.detail} onPress={() => router.push("/announcements")} />
                ))}
              </ListGroup>
            </>
          )}
          {(portal.campaigns.length > 0 || portal.issues.length > 0) && (
            <>
              <SectionHeader title="Advocacy" />
              <ListGroup>
                {portal.campaigns.map((c) => (
                  <ListRow key={c.id} icon="flag" tone="orange" title={c.title} subtitle={c.detail} onPress={() => router.push("/advocacy")} />
                ))}
                {portal.issues.map((i) => (
                  <ListRow key={i.id} icon="alert-circle" tone="orange" title={i.title} subtitle={i.detail} onPress={() => router.push(`/advocacy/${i.id}`)} />
                ))}
              </ListGroup>
            </>
          )}
        </>
      )}
    </Screen>
  );
}
