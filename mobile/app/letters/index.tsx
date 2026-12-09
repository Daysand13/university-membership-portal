import { router } from "expo-router";
import { useApi, useRefreshOnReturn } from "../../src/data/useApi";
import { Body, Button, Empty, Heading, Screen } from "../../src/ui/components";
import { ListGroup, ListRow } from "../../src/ui/kit";
import { Loaded } from "../../src/ui/loaded";

/** A person's letters: open one to edit or download it, or write a new one. */

type Letters = {
  price: string;
  letters: { id: string; title: string; subject: string | null; recipientName: string | null; updatedAt: string; paid: boolean }[];
};

const dateFormat = new Intl.DateTimeFormat("en-GH", { day: "numeric", month: "short", year: "numeric" });

export default function LettersScreen() {
  const state = useApi<Letters>("/letters");
  useRefreshOnReturn(state.refresh);
  return (
    <Loaded state={state} what="your letters">
      {(data) => (
        <Screen scroll>
          <Heading>Letters</Heading>
          <Body muted>Write a formal letter here and download it as a PDF, laid out properly. Writing is free; each letter costs {data.price} to download.</Body>
          <Button label="Write a new letter" onPress={() => router.push("/letters/new")} />
          {data.letters.length === 0 ? (
            <Empty title="No letters yet" description="Letters you write are kept here, so you can come back to them." />
          ) : (
            <ListGroup>
              {data.letters.map((l) => (
                <ListRow
                  key={l.id}
                  icon={l.paid ? "document-text" : "create"}
                  tone={l.paid ? "green" : "teal"}
                  title={l.title}
                  subtitle={[l.recipientName ? `To ${l.recipientName}` : null, `Edited ${dateFormat.format(new Date(l.updatedAt))}`, l.paid ? "Paid" : null].filter(Boolean).join(" · ")}
                  onPress={() => router.push(`/letters/${l.id}`)}
                />
              ))}
            </ListGroup>
          )}
        </Screen>
      )}
    </Loaded>
  );
}
