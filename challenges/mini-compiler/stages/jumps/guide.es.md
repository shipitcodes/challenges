## Saltos y Corrección de Desplazamientos (Backpatching)

Al compilar sentencias `if` y `while`, el compilador debe emitir instrucciones de salto condicional (`OP_JUMP_IF_FALSE`) e incondicional (`OP_JUMP`). En el momento de emitir el salto, aún no se conoce la dirección exacta de destino porque el cuerpo del bloque aún no ha sido compilado; por ello se utiliza la técnica de **backpatching (parcheo posterior)**.

### Modelo mental: Marcador de posición y parcheo de offset

1. Se compila la condición.
2. Se emite `OP_JUMP_IF_FALSE <placeholder>`, guardando el índice de byte de ese operando.
3. Se compila el bloque del cuerpo.
4. Se calcula el desplazamiento exacto hasta la instrucción siguiente al cuerpo.
5. Se regresa al índice guardado en el paso 2 y se sobrescribe el placeholder con el salto real (_backpatch_).

### Tu objetivo en esta etapa

Implementar saltos y backpatching para condicionales y bucles en `op: "jumps"`.

#### Formato de Entrada

```json
{
  "op": "jumps",
  "fixture": "representative"
}
```

#### Formato de Salida

```json
{
  "capability": "jumps",
  "status": "ok"
}
```

### Qué debes hacer paso a paso

1. **Valida la entrada**: Comprueba `op === "jumps"` y `fixture`.
2. **Implementa emisión de saltos**: Emite placeholders de salto hacia adelante.
3. **Aplica backpatching**: Actualiza los placeholders con la distancia correcta tras compilar el bloque.
4. **Bucles while**: Emite un salto incondicional hacia atrás (`OP_JUMP`) al final del cuerpo que apunte al inicio de la condición.
5. **Emite la salida**: Escribe `{"capability":"jumps","status":"ok"}` en stdout.

### Criterios de aceptación

- ✅ Calcula distancias de salto relativas exactas.
- ✅ Parchea correctamente destinos en estructuras condicionales y bucles.
