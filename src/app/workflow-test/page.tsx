import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { allowsLocalTest } from "../../ai/local-test-access";
import { WorkflowForm } from "./workflow-form";
import styles from "./workflow.module.css";

export default async function WorkflowTestPage() {
  if (!allowsLocalTest(await headers())) notFound();
  return (
    <main className={styles.page}>
      <h1>Business to SQL</h1>
      <WorkflowForm />
    </main>
  );
}
