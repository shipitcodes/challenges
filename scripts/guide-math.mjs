import katex from "katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";

const markdown = unified().use(remarkParse).use(remarkGfm).use(remarkMath);

/** Misma normalización de bloques compactos que usa el render de Shipcode. */
function normalizeDisplayMath(source) {
  return source.replace(
    /^(\s*)\$\$(.+)\$\$\s*$/gm,
    (_match, indentation, formula) =>
      `${indentation}$$\n${indentation}${formula}\n${indentation}$$`,
  );
}

/** Valida las fórmulas que Markdown renderizará; los ejemplos de código no cuentan. */
export function assertGuideMath(guide, path) {
  const source = normalizeDisplayMath(guide);
  const tree = markdown.parse(source);
  const pending = [tree];
  while (pending.length > 0) {
    const node = pending.pop();
    if (node.children) pending.push(...node.children);
    if (node.type !== "math" && node.type !== "inlineMath") continue;

    const location = `${path}:${node.position.start.line}`;
    if (node.type === "math") {
      const block = source.slice(
        node.position.start.offset,
        node.position.end.offset,
      );
      const lines = block.split("\n");
      if (lines.length < 2 || !/^\s*\${2,}\s*$/.test(lines.at(-1))) {
        throw new Error(`${location}: falta cerrar el bloque de matemáticas.`);
      }
    }

    try {
      katex.renderToString(node.value, {
        displayMode: node.type === "math",
        throwOnError: true,
        strict: false,
        trust: false,
      });
    } catch (error) {
      throw new Error(
        `${location}: fórmula inválida: ${error.message.slice(0, 250)}`,
        { cause: error },
      );
    }
  }
  return tree;
}
