import { gzipSync } from "node:zlib";

/** Identidad estable que acepta el contrato de publicación de producción. */
export const PUBLICATION_REPOSITORY = "shipitcodes/shipcode-challenges";

/**
 * La ruta de releases corre en una función de Vercel, que rechaza cuerpos de
 * más de 4,5 MB con `413 FUNCTION_PAYLOAD_TOO_LARGE`. El catálogo viaja con
 * gzip y este límite deja margen debajo del de la plataforma.
 */
export const MAX_CATALOG_REQUEST_BYTES = 4 * 1024 * 1024;

/**
 * Cuerpo de la petición del catálogo: JSON comprimido con gzip. La firma HMAC
 * se calcula sobre estos bytes, así el servidor la verifica antes de
 * descomprimir. Falla antes de cualquier petición si no cabe.
 */
export function catalogRequestBody(catalog, { repository, revision }) {
  const json = JSON.stringify({ repository, revision, catalog });
  const body = gzipSync(json);
  if (body.length > MAX_CATALOG_REQUEST_BYTES) {
    throw new Error(
      `El catálogo comprimido ocupa ${body.length} bytes; el máximo es ${MAX_CATALOG_REQUEST_BYTES}.`,
    );
  }
  return body;
}
