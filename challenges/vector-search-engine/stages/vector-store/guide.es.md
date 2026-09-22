## Almacén de Vectores en Memoria (Vector Store)

Los motores de búsqueda vectorial almacenan embeddings densos asociados a un identificador y metadatos arbitrarios. En esta etapa construirás el almacén base con operaciones de inserción/actualización (`upsert`) y eliminación (`delete`), asegurando la consistencia dimensional de los vectores.

### Modelo mental: Validación de dimensión y almacenamiento

- Cada registro tiene un `id` único (cadena), un arreglo numérico `vector` y un objeto opcional `metadata`.
- **Invariante de dimensión**: La dimensión la fija el primer vector insertado con éxito. Si un vector posterior tiene una longitud distinta, se rechaza inmediatamente con:
  `{"error": "dimension mismatch: expected <D>, got <D2>"}`.
- **Upsert**: Si el ID ya existe, reemplaza su vector y metadatos. Retorna:
  `{"ok": true, "id": id}`.
- **Delete**: Elimina el vector por su ID. Retorna:
  `{"ok": true, "deleted": true}`.

### Tu objetivo en esta etapa

Procesar comandos JSON línea por línea desde **stdin** y responder con el resultado por **stdout**.

#### Formato de Entrada

```json
{"op":"upsert","id":"a","vector":[1,2],"metadata":{"kind":"doc"}}
{"op":"delete","id":"a"}
```

#### Formato de Salida

```json
{"ok":true,"id":"a"}
{"ok":true,"deleted":true}
```

### Qué debes hacer paso a paso

1. **Lee línea por línea**: Procesa comandos JSON individuales.
2. **Maneja `"upsert"`**:
   - Si no hay dimensión fija en la base de datos, fija `dimension = vector.length`.
   - Si `vector.length !== dimension`: emite `{"error": "dimension mismatch: expected ${dimension}, got ${vector.length}"}`.
   - Guarda el vector y metadatos en un diccionario por `id`.
   - Emite `{"ok": true, "id": id}`.
3. **Maneja `"delete"`**:
   - Elimina la entrada del diccionario.
   - Emite `{"ok": true, "deleted": true}`.

### Criterios de aceptación

- ✅ Permite insertar y actualizar vectores por ID.
- ✅ Elimina registros existentes.
- ✅ Valida la consistencia de dimensiones rechazando vectores incompatibles.

## Cómo empezar y comprobar tu avance

Abre el README de la plantilla de tu lenguaje y ejecuta desde su raíz el comando `build` de `shipcode.yml`, si existe, seguido de `run`. La plantilla está incompleta: al principio debe fallar con un diagnóstico de implementación pendiente. Después de desarrollar esta etapa, usa `shipcode test`; conserva los comportamientos de las etapas anteriores y usa `shipcode submit` cuando pasen.

Puedes usar una biblioteca JSON para el sobre de entrada y salida. Esa biblioteca no debe resolver el algoritmo del proyecto. Si tu lenguaje no incluye JSON, añade una dependencia documentada y ajusta el comando build de shipcode.yml; comprueba la instalación en una carpeta limpia.

Los fragmentos con `Math`, `.shift()` o notación similar expresan ideas de algoritmo; no requieren JavaScript. Adáptalos a los tipos y bibliotecas de tu lenguaje. Un byte no equivale siempre a un carácter: en formatos binarios cuenta bytes y declara la codificación.
