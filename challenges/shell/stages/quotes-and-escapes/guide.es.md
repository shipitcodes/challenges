## Comillas y escapes

Tu shell ya separa palabras, expande variables y ejecuta programas con su propio `PATH`. Pero todavía no puede pasar un argumento con espacios, ni escribir un `$` literal. En esta etapa agregas las [reglas de comillas](https://pubs.opengroup.org/onlinepubs/9799919799/utilities/V3_chap02.html#tag_19_02 "Sección de POSIX que define las comillas y la barra invertida") de POSIX: comillas simples, comillas dobles y barra invertida. Son la diferencia entre `./args a b` (dos argumentos) y `./args 'a b'` (uno).

### Modelo mental: un lector con estados

Las comillas no son parte de la palabra: cambian **cómo** se lee lo que viene después y luego desaparecen. Tu lector pasa de un estado a otro mientras acumula la palabra actual:

```mermaid
---
title: Estados del lector de palabras
---
stateDiagram-v2
  [*] --> Normal
  Normal --> Simple: comilla simple
  Simple --> Normal: comilla simple
  Normal --> Doble: comilla doble
  Doble --> Normal: comilla doble
  Normal --> Escape: barra invertida
  Escape --> Normal: un carácter literal
  Doble --> EscapeDoble: barra invertida
  EscapeDoble --> Doble: carácter escapado
```

Las partes con y sin comillas que están pegadas forman **una sola** palabra: `a'b c'"d e"f` es la palabra `ab cd ef`.

### El contrato de esta etapa

- **Comillas simples** `'...'`: todo lo que hay dentro es literal, incluidos espacios, `$`, `\`, `#` y comillas dobles. Terminan en la siguiente comilla simple.
- **Comillas dobles** `"..."`: lo de dentro es literal, excepto:
  - `$?` y `$NOMBRE` se expanden, y su resultado se queda dentro de la misma palabra aunque tenga espacios;
  - `\` seguido de `$`, `"`, `\` o `` ` `` produce ese carácter; ante cualquier otro carácter, la barra se conserva (`"e\f"` es `e\f`).
- **Barra invertida** fuera de comillas: el carácter siguiente es literal y la barra desaparece (`a\ b` es una sola palabra `a b`; `\\` es `\`).
- `''` y `""` producen un **argumento vacío**. La regla de la etapa anterior sigue vigente solo para palabras sin comillas: `$NOPE` desaparece, pero `"$NOPE"` es un argumento vacío.
- Un `#` entre comillas o escapado no inicia comentario.
- Las comillas también protegen los operadores de las próximas etapas: `'|'`, `"<"`, `\>` y `'&'` siempre serán texto.
- En una asignación, el nombre y el `=` van sin comillas; el valor puede tenerlas: `MSG="it's  fine"`.
- El resultado de una expansión nunca se vuelve a analizar: si una variable contiene comillas, son texto.
- Una comilla sin cerrar al final de la línea es un **error de sintaxis**: escribe en stderr un mensaje que contenga `syntax error`, no ejecutes esa línea y termina el shell con código 2. Las líneas anteriores ya se ejecutaron. (En modo interactivo, informa el error y sigue.)
- No se requiere: expansión de comodines (`*`, `?`, `[`), tilde (`~`), sustitución de comandos ni `$'...'`. Las pruebas no usan esos caracteres sin comillas.

Ejemplo con el auxiliar `args`, que imprime cada argumento entre corchetes:

```sh
### setup
cat > args <<'EOF'
#!/bin/sh
for a in "$@"; do printf '[%s]\n' "$a"; done
EOF
chmod +x args
### script
X='hello world'
./args "$X" '$X' a\ b "" end
printf '%s|%s\n' 'left side' "right side"
```

```text
[hello world]
[$X]
[a b]
[]
[end]
left side|right side
```

### Cómo implementarlo

1. Agrega a tu lector una bandera "esta palabra tuvo comillas" además del texto acumulado; con ella decides si una palabra vacía se conserva.
2. Al ver `'`, copia caracteres sin interpretarlos hasta la siguiente `'`. Si se acaba la línea, es un error de sintaxis.
3. Al ver `"`, copia caracteres hasta la siguiente `"`, pero expande `$` y atiende `\` según las reglas de arriba.
4. Al ver `\` fuera de comillas, copia el siguiente carácter tal cual.
5. Haz las expansiones mientras lees, no en una pasada posterior sobre el texto: así no confundes un `$` literal con uno que había que expandir.
6. Un error de sintaxis se detecta antes de ejecutar nada de esa línea.

### Prueba local

```sh
cat > /tmp/escenario.sh <<'EOF'
echo 'a  b' "c   d" e\ f
echo '#no es comentario' # esto sí
X="dos  espacios"
echo "[$X]" '[$X]'
echo 'sin cerrar
EOF
sh harness/run.sh < /tmp/escenario.sh; echo "exit=$?"
```

Deberías ver tres líneas de salida y `exit=2` por la comilla sin cerrar.

### Si algo falla

- `[ab cd ef]` sale partido en varias palabras: terminas la palabra al cerrar una comilla en lugar de seguir acumulando.
- `[]` no aparece para `''`: tratas igual una palabra vacía con comillas y una expansión vacía sin comillas.
- `[$X]` sale como `[]`: estás expandiendo dentro de comillas simples.
- `[c\d]` sale como `[cd]`: dentro de comillas dobles, `\` solo escapa `$`, `"`, `\` y `` ` ``.
- La prueba de comilla sin cerrar da 0: ejecutas la línea incompleta o no terminas con código 2.

### Criterios de aceptación

- Las comillas simples conservan espacios.
- Las comillas dobles conservan espacios.
- Partes contiguas con y sin comillas forman una palabra.
- `''` y `""` producen argumentos vacíos.
- La barra invertida escapa el siguiente carácter.
- Dentro de comillas simples nada es especial.
- Las comillas dobles expanden variables sin dividirlas.
- Escapes `\"`, `\\` y `\$` dentro de comillas dobles.
- Un `#` entre comillas o escapado no es comentario.
- `"$NOPE"` conserva un argumento vacío; `$NOPE` desaparece.
- `printf` recibe su formato entre comillas.
- Una asignación acepta valores entre comillas.
- Una comilla simple sin cerrar es error de sintaxis (código 2).
- Una comilla doble sin cerrar es error de sintaxis (código 2).
