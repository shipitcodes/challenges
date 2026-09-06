# Shipcode Challenges

Fuente editorial de los proyectos de [Shipcode](https://github.com/shipitcodes/shipcode).
Aquí viven las guías, fases, etapas, contratos de pruebas y fuentes de los
starters. La aplicación de Shipcode no lee este repositorio en runtime: cada
cambio validado se compila a un catálogo canónico y se publica en Postgres y
Supabase Storage.

## Flujo de trabajo

```bash
pnpm install
pnpm check
pnpm export -- dist/catalog.json
```

1. Crea una rama.
2. Modifica una carpeta dentro de `challenges/`.
3. Ejecuta `pnpm check`.
4. Abre un pull request y revisa el diff editorial.
5. Ejecuta manualmente `Publish content` para sincronizar Shipcode. Cuando el
   primer catálogo real esté importado, el workflow podrá activarse en cada
   cambio de `main` conservando el mismo environment protegido.

No reutilices una `stableKey`. Puede cambiar el título, el slug visible o la
posición, pero la identidad de una fase, etapa o prueba publicada es permanente.

Consulta [CONTRIBUTING.md](CONTRIBUTING.md) y el
[proyecto de ejemplo](templates/challenge/challenge.json).

## Configuración de publicación

El environment de GitHub `production-content` necesita estos secrets:

- `SHIPCODE_CONTENT_SYNC_URL`: endpoint interno de publicación de Shipcode.
- `SHIPCODE_CONTENT_SYNC_SECRET`: secreto compartido para firmar el cuerpo.

Los secrets nunca están disponibles en workflows de pull requests.
