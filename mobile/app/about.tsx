import { useApi } from "../src/data/useApi";
import { makeStyles } from "../src/a11y/preferences";
import { Card, CoverImage, Heading, Screen } from "../src/ui/components";
import { Loaded } from "../src/ui/loaded";
import { Text } from "../src/ui/Text";
import { readable } from "../src/ui/html";

/** Who the association is: its mission, vision, values, history and who can join. */

type About = { title: string; imageUrl: string | null; sections: { title: string; body: string }[] };

const useStyles = makeStyles((t) => ({
  body: { fontSize: t.type.body, color: t.colours.ink, lineHeight: t.type.body * 1.6 },
}));

export default function AboutScreen() {
  const styles = useStyles();
  const state = useApi<About>("/pages/about", { cacheKey: "page-about" });
  return (
    <Loaded state={state} what="about the association">
      {(data) => (
        <Screen scroll>
          {data.imageUrl ? <CoverImage url={data.imageUrl} /> : null}
          <Heading>{data.title}</Heading>
          {data.sections.map((s) => (
            <Card key={s.title}>
              <Heading level={2}>{s.title}</Heading>
              <Text style={styles.body}>{readable(s.body)}</Text>
            </Card>
          ))}
        </Screen>
      )}
    </Loaded>
  );
}
