import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { alphaAllowedHost } from "../../ai/alpha-access";
import { allowsLocalTest } from "../../ai/local-test-access";
import AlphaWorkspace from "./workspace";
import "../visual-prototype/workspace.css";
import "./alpha.css";

export const metadata = { title: "משאלה עסקית ל־SQL | אלפא", robots: { index: false, follow: false } };

export default async function AlphaPage() {
  const incoming = await headers();
  if (!alphaAllowedHost(incoming) && !allowsLocalTest(incoming)) notFound();
  return <AlphaWorkspace />;
}
