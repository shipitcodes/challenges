import { z } from "zod";

export const slugSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

// Un valor JSON, o uno por línea no vacía (JSON Lines).
function isJsonOutput(text) {
  const parses = (value) => {
    try {
      JSON.parse(value);
      return true;
    } catch {
      return false;
    }
  };
  if (parses(text)) return true;
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
  return lines.length > 0 && lines.every(parses);
}

const localeSchema = z.string().regex(/^[a-z]{2}(?:-[A-Z]{2})?$/);

export const challengeFileSchema = z.strictObject({
  slug: slugSchema,
  category: z.enum([
    "systems",
    "networking",
    "databases",
    "languages",
    "tooling",
    "concurrency",
    "graphics",
    "security",
  ]),
  difficulty: z.enum(["beginner", "intermediate", "advanced", "expert"]),
  tags: z.array(slugSchema).min(1),
  languages: z.array(slugSchema).min(1),
  estimatedHours: z.number().int().positive(),
  status: z.enum(["available", "beta", "soon"]),
  publishedAt: z.iso.date(),
  defaultLocale: localeSchema,
});

export const challengeContentSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  summary: z.string().trim().min(1).max(1_000),
  overview: z.array(z.string().trim().min(1).max(10_000)).min(1),
  whatYouBuild: z.string().trim().min(1).max(10_000),
  whatYouLearn: z.array(z.string().trim().min(1).max(2_000)).min(1),
  whyItMatters: z.string().trim().min(1).max(10_000),
  prerequisites: z.array(z.string().trim().min(1).max(2_000)).min(1),
});

export const readinessSchema = z.strictObject({
  blockers: z.array(
    z.strictObject({
      key: slugSchema,
      reason: z.string().trim().min(1),
      exitCriteria: z.string().trim().min(1),
    }),
  ),
});

export const milestoneFileSchema = z.strictObject({
  stableKey: slugSchema,
  position: z.number().int().positive(),
  stageCount: z.number().int().nonnegative(),
});

export const milestoneContentSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(2_000),
});

export const stageFileSchema = z.strictObject({
  stableKey: slugSchema,
  slug: slugSchema,
  position: z.number().int().positive(),
  milestoneKey: slugSchema,
  optional: z.boolean().default(false),
  revisionVersion: z.number().int().positive().default(1),
});

export const stageContentSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  summary: z.string().trim().min(1).max(1_000),
  testLabels: z.record(slugSchema, z.string().trim().min(1).max(200)),
});

const referenceUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2_000)
  .refine(
    (value) => value.startsWith("https://") || value.startsWith("http://"),
    "La referencia debe usar http o https.",
  );

/** URLs por clave, compartidas entre locales. `default` cubre los tracks sin entrada. */
export const stageReferencesSchema = z.record(
  slugSchema,
  z.record(slugSchema, referenceUrlSchema),
);

export const testSpecSchema = z.strictObject({
  format_version: z.literal(1),
  timeout_ms: z.number().int().positive().max(30_000).default(2_000),
  tests: z
    .array(
      z.strictObject({
        key: slugSchema,
        name: z.string().trim().min(1).max(200),
        stdin: z
          .string()
          .max(256 * 1024)
          .default(""),
        expect: z
          .strictObject({
            stdout_equals: z
              .string()
              .max(256 * 1024)
              .optional(),
            // `json`: compara valores JSON sin importar espacios ni el orden
            // de las claves. Sin el campo, o con `exact`, compara bytes.
            stdout_compare: z.enum(["exact", "json"]).optional(),
            exit_code: z.number().int().min(0).max(255),
            stderr_contains: z
              .string()
              .max(256 * 1024)
              .optional(),
          })
          .refine(
            (expect) =>
              expect.stdout_compare !== "json" ||
              (expect.stdout_equals !== undefined &&
                isJsonOutput(expect.stdout_equals)),
            {
              path: ["stdout_equals"],
              message:
                "La comparación JSON necesita un stdout_equals con JSON válido.",
            },
          ),
      }),
    )
    .max(200),
});

export const technologiesSchema = z
  .array(
    z.strictObject({
      slug: slugSchema,
      name: z.string().trim().min(1).max(80),
      kind: z.literal("language"),
    }),
  )
  .min(1);

export const starterManifestSchema = z.strictObject({
  slug: slugSchema,
  challengeSlug: slugSchema,
  trackSlug: slugSchema,
  version: z.number().int().positive(),
  status: z.enum(["active", "retired"]),
  formatVersion: z.literal(1),
  minCliVersion: z
    .string()
    .regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/),
  platforms: z
    .array(
      z.strictObject({
        os: z.enum(["linux", "macos"]),
        architectures: z.array(z.enum(["x64", "arm64"])).min(1),
      }),
    )
    .min(1),
  requirements: z
    .array(
      z.strictObject({
        kind: z.literal("executable"),
        name: z.string().trim().min(1).max(80),
        versionRange: z.string().trim().min(1).max(80).optional(),
      }),
    )
    .default([]),
  variables: z
    .array(
      z.enum([
        "project_name",
        "challenge_slug",
        "track_slug",
        "content_locale",
      ]),
    )
    .default([]),
  renderPaths: z.array(z.string().trim().min(1).max(240)).default([]),
});
