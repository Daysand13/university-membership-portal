import { useState } from "react";
import { View } from "react-native";
import { useApi } from "../../src/data/useApi";
import { makeStyles } from "../../src/a11y/preferences";
import { Body, Button, Card, Empty, Heading } from "../../src/ui/components";
import { FormAlert, TextField } from "../../src/ui/form";
import { ListGroup, ListRow, SectionHeader, StatusPill } from "../../src/ui/kit";
import { confirmFirst, FormScreen, Loaded, saidDone, useSend } from "../../src/ui/loaded";
import { Text } from "../../src/ui/Text";
import { openFile } from "../../src/services/files";
import { AttachProblem, attachDocument, type Attached } from "../../src/join/attach";
import { spacing } from "../../src/theme";

/** Papers shared with patrons, and sharing one with the executive (who review it first). */

type Docs = {
  documents: { id: string; title: string; description: string | null; category: string; createdAt: string }[];
  uploads: { id: string; title: string; description: string | null; status: string; statusLabel: string; canDelete: boolean; createdAt: string }[];
};

const useStyles = makeStyles((t) => ({
  muted: { fontSize: t.type.small, color: t.colours.muted, lineHeight: t.type.small * 1.5 },
  title: { fontSize: t.type.subheading, fontWeight: "800", color: t.colours.heading },
}));

export default function PatronDocumentsScreen() {
  const styles = useStyles();
  const state = useApi<Docs>("/patron/documents");
  const { busy, problem, errors, send, setProblem } = useSend();
  const [sharing, setSharing] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<Attached | null>(null);
  const [attaching, setAttaching] = useState(false);

  const attach = async () => {
    setAttaching(true);
    setProblem(null);
    try {
      const picked = await attachDocument("document");
      if (picked) setFile(picked);
    } catch (err) {
      setProblem(err instanceof AttachProblem ? err.message : "The file couldn't be attached.");
    } finally {
      setAttaching(false);
    }
  };

  const share = async () => {
    const reply = await send<{ message: string }>("/patron/documents", { action: "upload", title, description, fileToken: file?.token ?? "" });
    if (!reply) return;
    setSharing(false);
    setTitle("");
    setDescription("");
    setFile(null);
    saidDone(reply.message);
    await state.refresh();
  };

  return (
    <Loaded state={state} what="the documents">
      {(data) => {
        const groups = new Map<string, Docs["documents"]>();
        for (const d of data.documents) groups.set(d.category, [...(groups.get(d.category) ?? []), d]);
        return (
          <FormScreen>
            <Heading>Documents</Heading>

            {sharing ? (
              <Card>
                <SectionHeader title="Share a document" />
                <Body muted>The executive reviews it before it's shared with other patrons.</Body>
                <TextField label="Title" value={title} onChange={setTitle} required error={errors.title} />
                <TextField label="What it is (optional)" value={description} onChange={setDescription} multiline error={errors.description} />
                {file ? <Text style={styles.muted}>Attached: {file.name}</Text> : null}
                <Button label={file ? "Choose a different file" : "Attach the file"} variant="outline" busy={attaching} onPress={() => void attach()} />
                {errors.file ? <Text style={styles.muted}>{errors.file[0]}</Text> : null}
                <FormAlert message={problem} />
                <Button label="Send to the executive" busy={busy} disabled={!file || title.trim().length < 3} onPress={() => void share()} />
                <Button label="Cancel" variant="outline" onPress={() => setSharing(false)} />
              </Card>
            ) : (
              <Button label="Share a document" variant="outline" onPress={() => setSharing(true)} />
            )}

            {data.documents.length === 0 ? (
              <Empty title="No documents yet" />
            ) : (
              [...groups.entries()].map(([category, docs]) => (
                <View key={category} style={{ gap: spacing.sm }}>
                  <SectionHeader title={category} />
                  <ListGroup>
                    {docs.map((d) => (
                      <ListRow
                        key={d.id}
                        icon="document-text"
                        tone="teal"
                        title={d.title}
                        subtitle={d.description ?? undefined}
                        onPress={() => void openFile("patron-document", d.id, d.title)}
                        accessibilityHint="Opens the document"
                      />
                    ))}
                  </ListGroup>
                </View>
              ))
            )}

            {data.uploads.length > 0 && (
              <>
                <SectionHeader title="What you've shared" />
                {data.uploads.map((u) => (
                  <Card key={u.id}>
                    <Text style={styles.title}>{u.title}</Text>
                    <StatusPill label={u.statusLabel} tone={u.status === "PUBLISHED" ? "good" : "warn"} />
                    {u.canDelete && (
                      <Button
                        label="Withdraw it"
                        variant="outline"
                        onPress={() =>
                          confirmFirst("Withdraw this document?", "The executive won't see it any more.", "Withdraw", async () => {
                            if (await send("/patron/documents", { action: "delete", id: u.id })) await state.refresh();
                          })
                        }
                      />
                    )}
                  </Card>
                ))}
              </>
            )}
            {!sharing && <FormAlert message={problem} />}
          </FormScreen>
        );
      }}
    </Loaded>
  );
}
