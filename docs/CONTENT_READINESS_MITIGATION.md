# Mitigación de claridad y preparación del contenido

Fecha: 2026-09-22. Seguimiento de [la auditoría inicial](CONTENT_READINESS_AUDIT.md).

> **Actualización 2026-11-12.** Este documento describe la contención de
> septiembre y se conserva como historial. Los 18 proyectos retenidos se
> reconstruyeron: 17 pasan a `beta` y `container-runtime` sigue en `soon` con un
> único bloqueo de capacidades del sandbox. El estado vigente, la evidencia y las
> comprobaciones previas a publicar están en
> [la preparación para beta](BETA_READINESS.md).

Se corrigieron defectos reproducibles y se bloqueó la habilitación de proyectos
que todavía no sostienen sus promesas. **Esto no significa que los 22 proyectos
estén terminados:** cuatro conservan el estado `beta` y 18 pasan a `soon`.
La contención es local al catálogo; estos cambios no se han publicado.

## Estado por hallazgo

| Hallazgo                                           | Mitigación aplicada                                                                                                                                                                                                                                                  | Trabajo pendiente                                                                                                                                                                                         |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F01: contratos de reconocimiento sin funcionalidad | Git, key-value-db, mini-compiler, raytracer, shell y sqlite-reader quedan en `soon`. El compilador rechaza habilitar contratos que solo devuelven `capability`/`status`.                                                                                             | Sustituir sus contratos por entradas concretas y resultados observables; completar integraciones. Los contratos anteriores siguen en el árbol como contenido pendiente, no como evidencia de preparación. |
| F02: HMAC                                          | Corregida la clave del ejemplo y contrato; todos sus casos exitosos contrastados con una implementación independiente.                                                                                                                                               | Ninguno para el defecto identificado.                                                                                                                                                                     |
| F03: DNS                                           | Corregidos puntero y offset de compresión, documentado el reloj de caché y corregida la caducidad, con caso de frontera.                                                                                                                                             | Integración real del resolver; proyecto bloqueado.                                                                                                                                                        |
| F04: grep                                          | Corregida búsqueda de subcadenas, fixtures con NUL real y contradicción sobre el uso de motores regex externos.                                                                                                                                                      | CLI e integración de archivos; proyecto bloqueado.                                                                                                                                                        |
| F05: GC                                            | Recalculados casos de recolección generacional; definidas raíces, referencias antiguas, edad y promoción en ambos idiomas.                                                                                                                                           | Integración del recolector; proyecto bloqueado.                                                                                                                                                           |
| F06: promesas sin artefacto integrado              | Bloqueos explícitos para http-server, redis, dns-resolver, bittorrent, container-runtime, thread-pool, grep, coding-agent y garbage-collector, además de los seis proyectos de F01.                                                                                  | Implementar y comprobar la integración descrita por cada proyecto.                                                                                                                                        |
| F07: HNSW                                          | vector-search-engine bloqueado con criterio de salida concreto.                                                                                                                                                                                                      | Definir construcción determinista, parámetros, desempates y contratos que prueben el índice.                                                                                                              |
| F08: libertad semántica de JSON                    | json-parser bloqueado; se conserva la libertad de representación prometida.                                                                                                                                                                                          | Comparación semántica coordinada con plataforma/CLI y pruebas de equivalencia; no se ha cambiado el matcher externo.                                                                                      |
| F09: ambigüedades                                  | Aclaradas reglas de work stealing, caducidad DNS, regex, errores/notificaciones MCP, formato de salida y redondeo neuronal. Eliminados contadores NFA autodeclarados, añadidas entradas patológicas y corregido un caso de capturas imposible. Lisp queda bloqueado. | Resolver representación AST y límites de errores de Lisp; demostrar integración en proyectos bloqueados.                                                                                                  |
| F10: ejemplos y preparación                        | Reparados ejemplos JSON y notación matemática; añadido recorrido inicial en ambos idiomas para los 22 proyectos; nuevas versiones de starters de coding-agent; comprobación real de stdin, salida y error esperado en todos los starters.                            | Validación visual en la aplicación, recorrido completo de alumnos y dependencias de las futuras integraciones.                                                                                            |
| F11: soluciones completas en guías                 | Retiradas implementaciones completas de entrenamiento/inferencia neuronal; conservadas explicaciones y derivaciones con instrucciones de precisión.                                                                                                                  | Revisión pedagógica con alumnos, sin asumirla realizada por las pruebas automáticas.                                                                                                                      |

## Catálogo y criterios de habilitación

Permanecen en `beta`: **hash-functions, mcp-server, neural-network y regex-engine**,
con 26 etapas exportables. `beta` sigue indicando contenido en evaluación, no
certificación de un recorrido completo en producción.

Cada proyecto bloqueado contiene `readiness.json`, con una razón y un criterio
verificable para cerrar cada pendiente. Sus páginas de introducción en español e
inglés indican que está en preparación. El compilador impide asignar un estado
iniciable mientras existan bloqueos y omite las etapas ejecutables de `soon` en
la exportación. El reporte de calidad separa etapas previstas y habilitadas.

Para habilitar un proyecto, hay que satisfacer sus criterios, aportar evidencia
de contratos e integración, cerrar los bloqueos y revisar el estado. Borrar un
bloqueo sin resolverlo no es una remediación; los contratos triviales tienen
además una comprobación independiente para impedir su habilitación accidental.

## Conservación de versiones

Once etapas tienen contratos corregidos en revisión 2 y conservan los bytes de
su revisión anterior en `revisions/1.json`. `pnpm version:stage` archiva el
contrato antes de modificarlo y el compilador verifica la presencia de su
historial. Esto permite exportar un número de revisión nuevo; la migración de
intentos ya existentes depende de la plataforma y no se ha ejecutado aquí.

Los starters Python y TypeScript de coding-agent tienen nuevas versiones 2.
Sus versiones anteriores se retiraron sin modificar sus templates. Hay 72
manifiestos en total, con 66 starters activos.

## Evidencia y límites

- 17 pruebas del repositorio, incluidas regresiones de bloqueos, versiones,
  ejemplos JSON de las 402 guías, HMAC, DNS, grep, GC y regex.
- Los 66 starters activos compilan o arrancan y responden al primer input de
  su proyecto con el error esperado de implementación pendiente: cero omitidos.
  Se incluyeron los dos tracks Zig usando Zig 0.15.2 en Linux.
- Validación del catálogo, esquemas generados y formato del repositorio.
- Las revisiones históricas se conservan sin reformatear; los templates
  históricos se conservan intactos.

Estas comprobaciones no equivalen a resolver todas las etapas con implementaciones
completas. Tampoco certifican todos los enlaces externos, estimaciones de tiempo,
renderizado visual, otros sistemas operativos o el flujo de la aplicación
desplegada. La preparación de los 18 proyectos bloqueados requiere el trabajo
indicado arriba; no se oculta ese pendiente con cambios editoriales.
