## Antes de escribir código

En este proyecto construirás un programa que recibe un documento JSON por la entrada estándar, lo convierte en tus propias estructuras de datos y lo vuelve a escribir en una **forma canónica**: una sola manera fija de escribir cada valor. Si el documento es inválido, el programa explica qué falló y dónde. No necesitas teoría de compiladores: esta lección te da el mapa completo antes de avanzar.

> **Esta es una etapa de lectura.** No tienes que ejecutar `shipcode test` ni `shipcode submit`. Cuando termines, usa **Marcar como leída y continuar**.

## Qué es JSON

[JSON](https://www.rfc-editor.org/rfc/rfc8259 "RFC 8259: la especificación oficial del formato JSON") es texto con reglas precisas. Puede representar siete clases de valores:

- `null`, `true` y `false`;
- números, como `42`, `-3.5` o `6.02e23`;
- cadenas entre comillas dobles, como `"hola"`;
- arrays, como `[1, true, null]`;
- objetos, como `{"nombre":"Ana"}`.

Un documento JSON contiene exactamente **un valor raíz**. Por eso `null` es válido, pero `null true` no lo es: sobran caracteres después del primer valor.

## Texto y valor no son lo mismo

Muchos textos distintos representan el mismo valor. Estos dos documentos describen el mismo objeto:

```json
{ "b": 1, "a": 1.5 }
```

```json
{ "a": 1.5, "b": 1 }
```

El espacio, el orden de las claves y la forma de escribir un número son libertades **de quien escribe la entrada**. Tu programa acepta todas esas variantes y siempre produce la misma salida:

```text
{"a":1.5,"b":1}
```

Esa salida sigue reglas que conocerás etapa por etapa: sin espacios, claves ordenadas, números decimales exactos y un escapado fijo para las cadenas. Las escribirás tú mismo, a partir del árbol que construye tu parser. Así las pruebas pueden comparar el texto exacto sin depender del serializador de ningún lenguaje, y una prueba nunca te juzga por un detalle que no esté explicado en la guía.

## Qué significa parsear

Parsear no es buscar palabras dentro del texto. Es leer desde una posición, reconocer una estructura completa y avanzar exactamente hasta el carácter siguiente. Imagina un dedo, llamado **cursor**, que empieza al inicio del texto:

1. ignora el espacio en blanco permitido;
2. mira el carácter actual para decidir qué clase de valor comienza;
3. consume todos los caracteres de ese valor;
4. ignora el espacio final;
5. comprueba que llegó al final del documento.

La función principal del parser puede pensarse como una pregunta: «¿qué valor empieza aquí?». Si ve `n`, intenta leer `null`; si ve `"`, lee una cadena; si ve `[`, lee un array. Arrays y objetos vuelven a hacer la misma pregunta para sus elementos, y de ahí nace la recursión.

```mermaid
---
title: Del texto de entrada a la salida canónica
---
flowchart LR
  stdin["stdin: bytes UTF-8"] --> texto["Texto: lista de caracteres"]
  texto --> parser["Parser con cursor"]
  parser --> arbol["Tus valores: el árbol"]
  arbol --> impresora["Impresora canónica"]
  impresora --> stdout["stdout"]
  parser -- "documento inválido" --> stderr["stderr: error: ..."]
```

## Las piezas que construirás

El curso divide el trabajo en seis incrementos. Cada etapa conserva lo anterior:

1. **Valores literales**: el cursor, el espacio permitido y `null`, `true`, `false`.
2. **Números**: la gramática de JSON y una representación decimal exacta.
3. **Cadenas**: escapes, `\uXXXX` y pares sustitutos de Unicode.
4. **Arrays**: la primera estructura recursiva.
5. **Objetos**: claves, valores, claves repetidas y el documento completo.
6. **Errores y límites**: línea y columna en cada error, y protección contra entradas hostiles.

Cuando llegues a objetos, tu parser ya sabrá leer todos los valores que pueden aparecer dentro de ellos.

## El contrato del proyecto

Tu programa lee **un documento JSON completo desde la entrada estándar (stdin)**, codificado en UTF-8.

- Si es válido, escribe su forma canónica en **stdout**, seguida de un salto de línea, y termina con código **0**.
- Si es inválido, no escribe nada en stdout, escribe **una línea** que empieza con `error:` en **stderr** y termina con código **1**.

Cada etapa define el mensaje exacto de sus errores, por ejemplo `error: invalid literal`. En la última etapa añadirás la línea y la columna: `error: line 1, column 4: invalid literal`. Los mensajes están en inglés para que el contrato sea idéntico en cualquier idioma del curso.

Si estos nombres son nuevos:

- **stdin** es el texto que recibe el programa;
- **stdout** es la salida normal, reservada para el resultado;
- **stderr** es la salida de diagnóstico, reservada para errores;
- el **código de salida** es 0 cuando todo salió bien y 1 cuando el documento es inválido.

## Qué puedes usar y qué no

No uses ninguna biblioteca JSON, ni para leer ni para escribir: ni `JSON.parse`/`JSON.stringify`, ni el módulo `json` de Python, ni `encoding/json` de Go, ni una dependencia equivalente en Java. El parser **y** la impresora canónica son el proyecto. La impresora es corta y la construirás poco a poco.

Sí puedes usar todo lo demás de la biblioteca estándar: cadenas, listas, mapas o diccionarios, ordenamiento, constructores de texto, codificación UTF-8 y la conversión de dígitos que ya validaste a un entero.

## Cómo trabajar sin atascarte

En cada etapa sigue un ciclo pequeño:

1. lee el objetivo y escribe dos o tres ejemplos a mano;
2. implementa el caso válido más sencillo;
3. prueba manualmente un caso válido y uno inválido;
4. revisa los criterios de aceptación;
5. ejecuta `shipcode test`: corre las pruebas de la etapa actual y también las de las etapas que ya completaste;
6. corrige un fallo a la vez y registra el avance con `shipcode submit` cuando todo pase.

Las pruebas describen comportamiento observable, no la forma interna de tu código. Puedes elegir nombres, tipos y archivos que tengan sentido en tu lenguaje.

## Antes de continuar

Asegúrate de poder explicar con tus palabras:

- por qué debe existir un cursor;
- cuál es la diferencia entre el texto de entrada y el valor que representa;
- por qué `null true` debe fallar;
- por qué la salida canónica es igual para `{"b":1,"a":1.5}` y `{ "a": 1.50, "b": 1e0 }`;
- qué se escribe en stdout y qué se escribe en stderr.

No hace falta memorizar nada. Puedes volver a esta página cuando una etapa posterior mencione estos conceptos.
