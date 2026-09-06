# Contribuir contenido

El contenido y los comentarios editoriales se escriben en español neutro de
México. Las identidades técnicas (`slug`, `stableKey`, claves de tests) usan
minúsculas y guiones.

## Estructura

- `challenge.json`: metadata independiente del idioma.
- `content/<locale>.json`: portada localizada del proyecto.
- `milestones/<stable-key>/milestone.json`: identidad y orden de una fase.
- `milestones/<stable-key>/<locale>.json`: nombre y descripción de la fase.
- `stages/<stable-key>/stage.json`: identidad, slug, orden y fase de la etapa.
- `stages/<stable-key>/content/<locale>.json`: título, resumen y etiquetas de tests.
- `stages/<stable-key>/guide.<locale>.md`: guía visible.
- `stages/<stable-key>/tests.json`: contrato ejecutable compartido por idiomas.
- `starters/<track>/<version>/starter.json` y `template/`: starter versionado.

## Cambios incompatibles

- Editar expectativas o entradas de un test crea otra revisión en la plataforma.
- Retirar o reordenar etapas requiere revisar el impacto sobre intentos activos.
- Modificar cualquier archivo de un starter exige aumentar su versión.
- Renombrar una `stableKey` equivale a retirar una entidad y crear otra.

Antes de abrir un pull request ejecuta `pnpm check`. No incluyas soluciones,
credenciales, `.shipcode/context.json`, artefactos compilados ni dependencias.
