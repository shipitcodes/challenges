## Recolector Generacional: Hipótesis Generacional Débil

La gran mayoría de los objetos mueren jóvenes (variables temporales, strings intermedios). Los recolectores generacionales dividen la memoria en **Generación Joven (Young)** y **Generación Vieja (Old)**.

### Modelo mental: Minor GC y Promoción

- **Minor GC**: Solo recolecta la generación joven.
- **Envejecimiento y Promoción**: Cada objeto en la generación joven tiene una edad (`age`). Si sobrevive a un ciclo y alcanza el umbral de supervivencia (edad $ge 2$), se **promociona** a la generación vieja (`promoted`).
- **Remembered Set**: Punteros desde la generación vieja hacia la generación joven (`oldRefs`) que deben considerarse como raíces para que los objetos jóvenes no sean recolectados erróneamente.

### Tu objetivo en esta etapa

Leer por **stdin** un JSON con `op: "minor-gc"`, la lista de objetos jóvenes con su edad `young: [[id, edad], ...]`, referencias desde viejos `oldRefs: [[idViejo, idJoven], ...]` y las `roots`. Determinar qué objetos son promocionados, cuáles recolectados y cuáles registrados en el remembered set.

#### Formato de Entrada

```json
{
  "op": "minor-gc",
  "young": [
    [1, 1],
    [2, 3]
  ],
  "oldRefs": [[10, 2]],
  "roots": [1]
}
```

#### Formato de Salida

```json
{
  "promoted": [2],
  "collected": [1],
  "remembered": [10]
}
```

### Qué debes hacer paso a paso

1. **Identifica objetos que alcanzan la madurez (edad >= 2)**:
   - Se promocionan a la generación vieja: añádelos a `promoted`.
2. **Identifica objetos sobrevivientes no promocionados**:
   - Si no alcanzan la edad de promoción y no tienen referencias vivas, son recolectados en `collected`.
3. **Registra las raíces recordadas**:
   - Extrae los IDs de la generación vieja de `oldRefs` en `remembered`.
4. **Emite la salida**: Escribe el resultado estructurado en stdout.

### Criterios de aceptación

- ✅ Promociona objetos con edad superior al umbral.
- ✅ Rastrea las referencias intergeneracionales (Remembered Set).
