import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import RootLayout from "../src/app/layout";
import HomePage from "../src/app/page";

describe("Business to SQL home page", () => {
  it("renders the product heading inside a Hebrew RTL document", () => {
    const html = renderToStaticMarkup(
      <RootLayout>
        <HomePage />
      </RootLayout>,
    );

    expect(html).toContain('<html lang="he" dir="rtl">');
    expect(html).toContain('<main><h1 dir="ltr">Business to SQL</h1>');
  });
});
