import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { assertGuideMath } from "../scripts/guide-math.mjs";

test("validates inline, compact and multiline formulas", () => {
  assert.doesNotThrow(() =>
    assertGuideMath(
      String.raw`El bit $k$ selecciona una entrada.

$$\text{Ch}(x,y,z)=(x\land y)\oplus(\neg x\land z)$$

$$
\frac{x}{y}
$$

## Salida y errores

Emite JSON.`,
      "guide.es.md",
    ),
  );
});

test("rejects the broken negation and swallowed instructions from the incident", () => {
  const guide =
    "$$ \\text{Ch}(x,y,z)=(x\\land y)\\oplus (\neg x\\land z)$$\n\n## Salida\n\nEmite $x$.\n$$";
  assert.throws(
    () => assertGuideMath(guide, "guide.es.md"),
    /guide\.es\.md:1: fórmula inválida/,
  );
});

test("rejects unterminated blocks and invalid inline LaTeX", () => {
  assert.throws(
    () => assertGuideMath("$$\nx+y", "guide.en.md"),
    /falta cerrar el bloque/,
  );
  assert.throws(
    () => assertGuideMath(String.raw`$\frac{x$`, "guide.en.md"),
    /fórmula inválida/,
  );
});

test("ignores math syntax inside code examples", () => {
  assert.doesNotThrow(() =>
    assertGuideMath(
      "`$\\frac{x$`\n\n```markdown\n$$\n\\invalid\n```\n\n~~~text\n$\\invalid$\n~~~",
      "guide.en.md",
    ),
  );
});

for (const locale of ["en", "es"]) {
  test(`the compression guide remains valid in ${locale}`, async () => {
    const guide = await readFile(
      new URL(
        `../challenges/hash-functions/stages/compression-round/guide.${locale}.md`,
        import.meta.url,
      ),
      "utf8",
    );
    assert.doesNotThrow(() => assertGuideMath(guide, `guide.${locale}.md`));
    assert.match(guide, /\\neg x/);
    assert.match(guide, /```json/);
  });
}
