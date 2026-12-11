import type { Element, ElementContent, Root } from "hast";
import { describe, expect, test } from "vitest";
import { remark } from "remark";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";
import { unified } from "unified";
import rehypeTableWrap from "./rehype-table-wrap.js";

function processMarkdown(md: string, options?: { label?: string }): string {
  return String(
    remark()
      .use(remarkGfm)
      .use(remarkRehype, { allowDangerousHtml: true })
      .use(rehypeTableWrap, options)
      .use(rehypeStringify, { allowDangerousHtml: true })
      .processSync(md),
  );
}

const TABLE = "| a | b |\n| - | - |\n| 1 | 2 |";

const el = (tagName: string, ...children: ElementContent[]): Element => ({
  type: "element",
  tagName,
  properties: {},
  children,
});
const text = (value: string): ElementContent => ({ type: "text", value });

describe("rehype-table-wrap", () => {
  test("wraps a markdown table in a scroll container", () => {
    const html = processMarkdown(TABLE);
    expect(html).toContain(
      '<div class="at-table-wrap" tabindex="0" role="region" aria-label="Table 1"><table>',
    );
    expect(html).toContain("</table></div>");
  });

  test("names the region after the table's caption", () => {
    const tree: Root = {
      type: "root",
      children: [
        el(
          "table",
          el("caption", text("Marks by "), el("em", text("cohort"))),
          el("tbody", el("tr", el("td", text("1")))),
        ),
      ],
    };
    const processor = unified().use(rehypeTableWrap).use(rehypeStringify);
    const html = processor.stringify(processor.runSync(tree));
    expect(html).toContain('role="region" aria-label="Marks by cohort"');
  });

  test("takes the fallback name as an option", () => {
    const html = processMarkdown(TABLE, { label: "Tabelle" });
    expect(html).toContain('aria-label="Tabelle 1"');
  });

  test("wraps every table in a document", () => {
    const html = processMarkdown(`${TABLE}\n\nsome prose\n\n${TABLE}`);
    expect(html.match(/at-table-wrap/g)).toHaveLength(2);
  });

  test("numbers uncaptioned tables so no two regions share a name", () => {
    const html = processMarkdown(`${TABLE}\n\nsome prose\n\n${TABLE}`);
    expect(html.match(/aria-label="[^"]*"/g)).toEqual([
      'aria-label="Table 1"',
      'aria-label="Table 2"',
    ]);
  });

  test("does not double-wrap on repeated runs", () => {
    const once = processMarkdown(TABLE);
    const twice = String(
      remark()
        .use(remarkGfm)
        .use(remarkRehype, { allowDangerousHtml: true })
        .use(rehypeTableWrap)
        .use(rehypeTableWrap)
        .use(rehypeStringify, { allowDangerousHtml: true })
        .processSync(TABLE),
    );
    expect(twice).toBe(once);
  });

  test("leaves non-table content untouched", () => {
    const html = processMarkdown("just a paragraph");
    expect(html).not.toContain("at-table-wrap");
  });
});
