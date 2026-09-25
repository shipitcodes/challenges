import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Figuras de una guía. Los límites coinciden con
 * `modules/challenges/guide-media.ts` de la plataforma.
 */
const MAX_GUIDE_ASSETS = 8;
const MAX_IMAGES_PER_GUIDE = 8;
const MAX_GUIDE_ASSET_BYTES = 120_000;
const MAX_GUIDE_ASSETS_BYTES = 400_000;
const MAX_MERMAID_CHARS = 12_000;
const MAX_CHART_SERIES = 12;
const ASSET_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*\.(?:svg|png|jpe?g|webp|gif)$/;
const MEDIA_BY_EXTENSION = {
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};

/**
 * Lee `assets/` y comprueba imágenes, gráficas y diagramas de cada guía.
 * Devuelve el mapa que viaja en el catálogo; vacío si la etapa no tiene figuras.
 */
export async function compileStageMedia(stageDirectory, guides) {
  const errors = [];
  const assetsDirectory = join(stageDirectory, "assets");
  let files = [];
  try {
    files = (await readdir(assetsDirectory, { withFileTypes: true })).filter(
      (entry) => !entry.name.startsWith("."),
    );
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  const assets = {};
  for (const entry of files) {
    if (!entry.isFile() || !ASSET_NAME.test(entry.name)) {
      errors.push(
        `${assetsDirectory}: ${entry.name} no es una imagen con nombre kebab-case.`,
      );
      continue;
    }
    const bytes = await readFile(join(assetsDirectory, entry.name));
    if (bytes.byteLength > MAX_GUIDE_ASSET_BYTES) {
      errors.push(
        `${assetsDirectory}/${entry.name}: supera el tamaño permitido.`,
      );
      continue;
    }
    const extension = entry.name.slice(entry.name.lastIndexOf(".") + 1);
    const mediaType = MEDIA_BY_EXTENSION[extension];
    const body =
      mediaType === "image/svg+xml"
        ? bytes.toString("utf8")
        : bytes.toString("base64");
    if (!assetIsSafe(mediaType, body)) {
      errors.push(`${assetsDirectory}/${entry.name}: no es una imagen segura.`);
      continue;
    }
    assets[entry.name] = { mediaType, body };
  }

  const cited = new Set();
  const totalBytes = Object.values(assets).reduce(
    (total, asset) =>
      total +
      (asset.mediaType === "image/svg+xml"
        ? Buffer.byteLength(asset.body)
        : Buffer.from(asset.body, "base64").byteLength),
    0,
  );
  if (Object.keys(assets).length > MAX_GUIDE_ASSETS) {
    errors.push(`${stageDirectory}: hay demasiadas imágenes.`);
  }
  if (totalBytes > MAX_GUIDE_ASSETS_BYTES) {
    errors.push(`${stageDirectory}: las imágenes superan el tamaño permitido.`);
  }

  for (const { locale, guide } of guides) {
    const scanned = scanGuideMedia(guide);
    const where = `${stageDirectory}/guide.${locale}.md`;
    if (scanned.invalidImage) {
      errors.push(
        `${where}: hay una imagen mal formada. Usa texto alternativo y https o assets/<archivo>.`,
      );
    }
    if (scanned.images.length > MAX_IMAGES_PER_GUIDE) {
      errors.push(`${where}: hay demasiadas imágenes.`);
    }
    for (const image of scanned.images) {
      const name = guideAssetName(image.destination);
      if (name) {
        cited.add(name);
        if (!assets[name]) {
          errors.push(`${where}: cita assets/${name} y esa imagen no existe.`);
        }
        continue;
      }
      if (!isSafeRemoteImageUrl(image.destination)) {
        errors.push(
          `${where}: la imagen debe usar https o assets/<archivo>, sin credenciales.`,
        );
      }
    }
    for (const fence of scanned.fences) {
      if (fence.language === "chart") {
        const chart = parseGuideChart(fence.code);
        if (!chart.ok) errors.push(`${where}: ${chart.message}`);
      }
      if (fence.language === "mermaid") {
        const code = fence.code.trim();
        if (!code) errors.push(`${where}: el diagrama está vacío.`);
        else if (code.length > MAX_MERMAID_CHARS) {
          errors.push(`${where}: el diagrama supera el tamaño permitido.`);
        }
      }
    }
  }

  for (const name of Object.keys(assets)) {
    if (!cited.has(name)) {
      errors.push(
        `${assetsDirectory}/${name}: no está citada por ninguna guía.`,
      );
    }
  }

  if (errors.length > 0) throw new Error(errors.join("\n"));
  return assets;
}

function guideAssetName(destination) {
  if (!destination.startsWith("assets/")) return undefined;
  const name = destination.slice("assets/".length);
  return ASSET_NAME.test(name) ? name : undefined;
}

function isSafeRemoteImageUrl(value) {
  if (value.length > 2_000) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" && url.username === "" && url.password === ""
    );
  } catch {
    return false;
  }
}

function assetIsSafe(mediaType, body) {
  if (mediaType === "image/svg+xml") return isSafeSvg(body);
  return rasterByteLength(mediaType, body) !== undefined;
}

function isSafeSvg(source) {
  const trimmed = source.trim();
  if (
    trimmed.length === 0 ||
    Buffer.byteLength(trimmed) > MAX_GUIDE_ASSET_BYTES ||
    trimmed.includes("\0")
  ) {
    return false;
  }
  if (
    !/^(?:<\?xml[\s\S]*?\?>\s*)?<svg[\s>]/i.test(trimmed) ||
    !/xmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/i.test(trimmed)
  ) {
    return false;
  }
  if (
    /<\s*(?:script|foreignObject|iframe|object|embed|image|use|link|meta|handler|set|animate)\b|<!ENTITY|<!DOCTYPE|javascript:|@import|expression\s*\(|on[a-z]+\s*=/i.test(
      trimmed,
    )
  ) {
    return false;
  }
  return referencesStayInside(trimmed);
}

/** Un enlace o un `url()` solo puede apuntar a un fragmento del propio SVG. */
function referencesStayInside(source) {
  const attributes =
    /\b(?:href|xlink:href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi;
  const paints = /url\s*\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]+))\s*\)/gi;
  for (const pattern of [attributes, paints]) {
    for (const match of source.matchAll(pattern)) {
      const value = (match[1] ?? match[2] ?? match[3] ?? "").trim();
      if (!value.startsWith("#")) return false;
    }
  }
  return true;
}

function rasterByteLength(mediaType, body) {
  const bytes = Buffer.from(body, "base64");
  if (bytes.toString("base64") !== body) return undefined;
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ok =
    (mediaType === "image/png" && bytes.subarray(0, png.length).equals(png)) ||
    (mediaType === "image/jpeg" &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff) ||
    (mediaType === "image/gif" &&
      (bytes.subarray(0, 6).toString("ascii") === "GIF87a" ||
        bytes.subarray(0, 6).toString("ascii") === "GIF89a")) ||
    (mediaType === "image/webp" &&
      bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
      bytes.subarray(8, 12).toString("ascii") === "WEBP");
  return ok ? bytes.byteLength : undefined;
}

function scanGuideMedia(source) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const images = [];
  const fences = [];
  let invalidImage = false;
  let index = 0;
  while (index < lines.length) {
    const line = lines[index] ?? "";
    const opening = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (opening) {
      const marker = opening[1];
      const language = (opening[2] ?? "").trim().split(/\s+/)[0] ?? "";
      const body = [];
      index += 1;
      const close = new RegExp(
        `^ {0,3}${marker[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}{${marker.length},}\\s*$`,
      );
      while (index < lines.length && !close.test(lines[index] ?? "")) {
        body.push(lines[index] ?? "");
        index += 1;
      }
      fences.push({ language, code: body.join("\n") });
      index += 1;
      continue;
    }
    const prose = proseImages(line);
    if (prose.invalid) invalidImage = true;
    images.push(...prose.images);
    index += 1;
  }
  return { images, fences, invalidImage };
}

function proseImages(line) {
  const text = line.replace(/`[^`\n]*`/g, " ");
  const images = [];
  const pattern = /!\[([^\]]*)\]\(([^)]*)\)/g;
  let cursor = 0;
  let match;
  while ((match = pattern.exec(text))) {
    if (text.slice(cursor, match.index).includes("![")) {
      return { images: [], invalid: true };
    }
    cursor = match.index + match[0].length;
    const parsed = parseImageDestination(match[2] ?? "");
    const alt = (match[1] ?? "").trim();
    if (
      !parsed ||
      !alt ||
      alt.length > 300 ||
      (parsed.title !== undefined && parsed.title.length > 300)
    ) {
      return { images: [], invalid: true };
    }
    images.push({ alt, destination: parsed.href, title: parsed.title });
  }
  if (text.slice(cursor).includes("![")) return { images: [], invalid: true };
  return { images, invalid: false };
}

function parseImageDestination(raw) {
  const value = raw.trim();
  const titled = /^(<[^>\n]+>|\S+)(?:\s+"([^"]*)")?$/.exec(value);
  if (!titled) return undefined;
  let href = titled[1] ?? "";
  if (href.startsWith("<") && href.endsWith(">"))
    href = href.slice(1, -1).trim();
  if (!href || /\s/.test(href)) return undefined;
  const title = titled[2]?.trim();
  return { href, title: title ? title : undefined };
}

function parseGuideChart(source) {
  const lines = source
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0)
    return { ok: false, message: "La gráfica está vacía." };
  let type;
  let title;
  let unit;
  const series = [];
  const seen = new Set();
  let started = false;
  for (const line of lines) {
    const meta = /^(type|title|unit):\s*(.*)$/.exec(line);
    if (!started && meta) {
      const key = meta[1];
      const value = (meta[2] ?? "").trim();
      if (!value) {
        return {
          ok: false,
          message: "La gráfica tiene una línea que no se entiende.",
        };
      }
      if (key === "type") {
        if (type) return { ok: false, message: "La gráfica repite un campo." };
        if (value !== "bar" && value !== "line") {
          return {
            ok: false,
            message: "La gráfica necesita type: bar o type: line.",
          };
        }
        type = value;
        continue;
      }
      if (key === "title") {
        if (title) return { ok: false, message: "La gráfica repite un campo." };
        if (value.length > 120) {
          return {
            ok: false,
            message: "El título de la gráfica es demasiado largo.",
          };
        }
        title = value;
        continue;
      }
      if (unit) return { ok: false, message: "La gráfica repite un campo." };
      if (value.length > 40) {
        return {
          ok: false,
          message: "La unidad de la gráfica es demasiado larga.",
        };
      }
      unit = value;
      continue;
    }
    started = true;
    const point = /^(.*?):\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*$/.exec(line);
    if (!point) {
      return {
        ok: false,
        message: "La gráfica tiene una línea que no se entiende.",
      };
    }
    const label = (point[1] ?? "").trim();
    if (!label)
      return { ok: false, message: "La gráfica tiene una etiqueta vacía." };
    if (label.length > 60) {
      return {
        ok: false,
        message: "La etiqueta de la gráfica es demasiado larga.",
      };
    }
    const numeric = Number(point[2]);
    if (!Number.isFinite(numeric) || Math.abs(numeric) > 1e12) {
      return { ok: false, message: "El valor de la gráfica no es válido." };
    }
    if (seen.has(label)) {
      return {
        ok: false,
        message: `La gráfica repite la etiqueta «${label}».`,
      };
    }
    seen.add(label);
    series.push(label);
  }
  if (!type)
    return {
      ok: false,
      message: "La gráfica necesita type: bar o type: line.",
    };
  if (!title) return { ok: false, message: "La gráfica necesita un título." };
  if (series.length === 0) {
    return { ok: false, message: "La gráfica necesita al menos un valor." };
  }
  if (series.length > MAX_CHART_SERIES) {
    return { ok: false, message: "La gráfica tiene demasiados valores." };
  }
  if (type === "line" && series.length < 2) {
    return {
      ok: false,
      message: "Una gráfica de línea necesita al menos dos valores.",
    };
  }
  return { ok: true };
}
