import { alphaAllowedHost, alphaEnabled } from "../../ai/alpha-access";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { allowsLocalTest } from "../../ai/local-test-access";
import { WorkflowForm } from "./workflow-form";
import styles from "./workflow.module.css";

export default async function WorkflowTestPage() {
  const incoming = await headers();
  if (!allowsLocalTest(incoming) && !alphaAllowedHost(incoming)) notFound();
  return (
    <main className={styles.page}>
      <h1>Business to SQL</h1>
      {alphaEnabled() && <p>Alpha ניסיונית</p>}
      <WorkflowForm />
    </main>
  );
}
