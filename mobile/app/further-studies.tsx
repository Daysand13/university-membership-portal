import { useAuth } from "../src/auth/AuthContext";
import { Empty, Screen } from "../src/ui/components";
import { StudentForm } from "../src/join/StudentForm";

/** A graduate registering with the association to study again: the student application, signed in. */
export default function FurtherStudiesScreen() {
  const { identity } = useAuth();
  if (identity?.audience !== "ALUMNI") {
    return (
      <Screen>
        <Empty title="This is for graduates" description="Switch to your Alumni Portal to register for further studies." />
      </Screen>
    );
  }
  return <StudentForm furtherStudies />;
}
