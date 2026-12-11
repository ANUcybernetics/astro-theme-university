import type { Element, ElementContent, Root } from "hast";
import type { Plugin } from "unified";
import { CONTINUE, visit } from "unist-util-visit";

// Markdown tables render full-width (styles/base.css sets `table { width:
// 100% }`, matching the deck stylesheet), but overflow is ignored on table
// boxes, so a wide table would push past its container with no way to scroll
// it. Wrap each table in a `.at-table-wrap` scroll container at the HAST
// layer instead — the CSS puts `overflow-x: auto` on the wrapper. The wrapper
// is a focusable, named region: Safari does not make scroll containers
// keyboard-focusable on its own, and a tab stop needs a role and a name for a
// screen reader to announce. The name is the table's caption, or `label` and
// the table's number among the uncaptioned ones ("Table 2"): regions that
// share a name are duplicate landmarks.
const isWrapper = (node: Root["children"][number] | Element): boolean =>
  node.type === "element" &&
  node.tagName === "div" &&
  Array.isArray(node.properties.className) &&
  node.properties.className.includes("at-table-wrap");

const textOf = (node: ElementContent): string =>
  node.type === "text"
    ? node.value
    : node.type === "element"
      ? node.children.map(textOf).join("")
      : "";

const captionOf = (table: Element): string =>
  table.children
    .filter((child) => child.type === "element" && child.tagName === "caption")
    .map(textOf)
    .join("")
    .trim();

const rehypeTableWrap: Plugin<[{ label?: string }?], Root> = ({ label = "Table" } = {}) => {
  return (tree) => {
    let uncaptioned = 0;
    visit(tree, "element", (node, index, parent) => {
      if (node.tagName !== "table" || parent === undefined || index === undefined) return CONTINUE;
      if (parent.type === "element" && isWrapper(parent)) return CONTINUE;
      const wrapper: Element = {
        type: "element",
        tagName: "div",
        properties: {
          className: ["at-table-wrap"],
          tabIndex: 0,
          role: "region",
          ariaLabel: captionOf(node) || `${label} ${++uncaptioned}`,
        },
        children: [node],
      };
      parent.children[index] = wrapper;
      // Revisit this index: the wrapper is skipped by the guard and traversal
      // then descends into the table normally, so tables nested in cells
      // (raw-HTML only — markdown can't nest them) are wrapped too.
      return index;
    });
  };
};

export default rehypeTableWrap;
