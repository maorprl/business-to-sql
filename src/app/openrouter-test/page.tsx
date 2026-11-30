import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { allowsLocalTest } from "../../ai/local-test-access";
import { OpenRouterTestForm } from "./test-form";

export default async function OpenRouterTestPage() {
  if (!allowsLocalTest(await headers())) notFound();

  return (
    <main style={{ width: "min(36rem, 100%)", boxSizing: "border-box", textAlign: "start" }}>
      <h1 style={{ fontSize: "2rem" }}>בדיקת OpenRouter מקומית</h1>
      <OpenRouterTestForm />
    </main>
  );
}
