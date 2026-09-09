## Compresión de Nombres DNS (Punteros de 14 bits)

Los nombres de dominio se repiten con frecuencia en un paquete DNS. Para ahorrar ancho de banda, DNS introdujo un mecanismo de compresión mediante punteros.

### Modelo mental: Punteros de compresión (`0xC0`)

Cuando se lee un nombre en el byte `offset`:

1. Si el primer byte tiene sus dos bits más significativos encendidos (`byte >= 0xC0` o `(byte & 0xC0) === 0xC0`):
   - Es un **puntero**. Ocupa **2 bytes**.
   - El puntero apunta al índice del paquete donde está guardado el nombre original:
     `targetOffset = ((byte & 0x3F) << 8) | nextByte`
   - El analizador salta a `targetOffset` para leer el nombre.
   - El siguiente dato en el flujo principal del paquete continuará inmediatamente después del puntero (`offset + 2`).
2. Si el byte es menor a `0xC0`:
   - Es una etiqueta ordinaria con longitud prefijada. Se leen sus caracteres y se avanza secuencialmente.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "decode-name"`, el paquete completo en hexadecimal `packetHex` y el índice en bytes `offset`. Devolver el nombre reconstruido en `name` y el `nextOffset` en bytes en el flujo del paquete.

#### Formato de Entrada

```json
{
  "op": "decode-name",
  "packetHex": "03777777076578616d706c6503636f6d0000010001c00c",
  "offset": 21
}
```

#### Formato de Salida

```json
{
  "name": "www.example.com",
  "nextOffset": 23
}
```

### Qué debes hacer paso a paso

1. **Convierte `packetHex` a bytes**: Obtén un buffer o arreglo de bytes a partir de la cadena hexadecimal.
2. **Algoritmo de resolución de nombres**:
   - Inicializa una lista de etiquetas (`labels = []`).
   - Rastrea el `cursor = offset`.
   - Determina `nextOffset`: la primera vez que encuentres un puntero (`byte >= 0xC0`), el `nextOffset` del paquete se fija como `cursor + 2`.
   - Si es puntero: salta a `targetOffset = ((byte & 0x3F) << 8) | packetBytes[cursor + 1]` y continúa leyendo allí.
   - Si es etiqueta: lee la longitud $L$; si $L === 0$, fin del nombre; si $L > 0$, lee los siguientes $L$ bytes como caracteres ASCII, agrégalos a `labels` y avanza.
3. **Une las etiquetas**: Une las etiquetas con puntos (`labels.join(".")`).
4. **Emite la salida**: Escribe `{"name": "<nombre>", "nextOffset": <offset>}` en stdout.

### Criterios de aceptación

- ✅ Sigue punteros de compresión para reconstruir el nombre original.
- ✅ Calcula correctamente el `nextOffset` tras consumir los 2 bytes del puntero.
- ✅ Soporta nombres combinados (etiquetas parciales seguidas de un puntero).
