## Servir ficheros estáticos de forma segura

Un servidor web debe entregar recursos como CSS, JavaScript o imágenes, pero **nunca** debe permitir que un usuario malicioso acceda a archivos confidenciales del sistema operativo mediante ataques de salto de directorio (_Directory Traversal_).

### Modelo mental: Resolución segura y tipos MIME

Al servir un archivo estático:

1. Se combina el directorio raíz (`root`) con la ruta solicitada (`target`).
2. Se **normaliza** la ruta resultante (resolviendo `..` y `.`).
3. **Validación de seguridad crítica**: La ruta normalizada debe comenzar **estrictamente** por la ruta `root`. Si intenta salir (ej. `/srv/public/../secret.txt` resolvería a `/srv/secret.txt`), el servidor debe abortar inmediatamente.
4. Se determina la cabecera `Content-Type` determinista según la extensión.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con la operación `"static"`, el directorio `root` y el `target` solicitado. Calcular la ruta absoluta segura y su `contentType`.

#### Formato de Entrada

```json
{
  "op": "static",
  "root": "/srv/public",
  "target": "/css/app.css"
}
```

#### Formato de Salida

```json
{
  "path": "/srv/public/css/app.css",
  "contentType": "text/css; charset=utf-8"
}
```

### Qué debes hacer paso a paso

1. **Validación de sintaxis**:
   - El `target` debe empezar obligatoriamente con `/`. Si no empieza con `/` (ej. `"style.css"`), emite `error` en stderr y sal con código 1.
2. **Normalización y prevención de traversal**:
   - Une `root` con `target`: `fullPath = path.normalize(root + target)`.
   - Comprueba que `fullPath` comience exactamente con `root`.
   - Si alguien intenta usar `..` para escapar de la raíz (como `"/srv/public/../secret.txt"` o `"/static/../../etc/passwd"`), detecta la violación, escribe `error` en stderr y sal con código 1.
3. **Mapeo de `Content-Type`**:
   - Obtén la extensión del archivo y asigna el tipo MIME correspondiente:
     - `.html` -> `"text/html; charset=utf-8"`
     - `.css` -> `"text/css; charset=utf-8"`
     - `.js` -> `"application/javascript; charset=utf-8"`
     - `.json` -> `"application/json; charset=utf-8"`
     - `.png` -> `"image/png"`
     - `.jpg` o `.jpeg` -> `"image/jpeg"`
4. **Emite la salida**: Escribe `{"path": fullPath, "contentType": contentType}` en stdout.

### Criterios de aceptación

- ✅ Resuelve la ruta canónica bajo la raíz especificada.
- ✅ Asigna el `Content-Type` correcto según la extensión.
- ✅ Bloquea cualquier intento de Directory Traversal (`..`) saliendo con código 1 y `error` en stderr.
- ✅ Rechaza targets que no inicien con `/`.
