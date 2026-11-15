## Silencio y precedencia de salida

Ya tienes todos los modos de salida: líneas, `-c` y `-l`. Esta etapa agrega
las dos banderas que se usan en scripts: `-q` (no imprimas nada, solo dime si
está) y `-s` (no me muestres errores de archivos). Con ellas queda completa la
regla que decide el código de salida.

### Modelo mental: el código de salida es la respuesta

En un script, `mygrep -q` no se usa para leer su salida sino para preguntar:

```sh
if mygrep -qs PermitRootLogin sshd.conf; then echo "configurado"; fi
```

Por eso `-q` puede terminar en cuanto conoce la respuesta: con la primera línea
seleccionada ya sabe que el resultado es 0, aunque antes haya fallado un
archivo. Sin `-q`, en cambio, hay que procesar todos los operandos y un error
gana.

```mermaid
---
title: Cómo se decide el código de salida
---
flowchart TD
  start[Argumentos] --> usage{¿Error de uso o patrón inválido?}
  usage -- sí --> two[Código 2, sin leer nada]
  usage -- no --> read[Procesar operandos en orden]
  read --> q{¿-q y una línea seleccionada?}
  q -- sí --> zero[Código 0 de inmediato]
  q -- no --> done[Fin de los operandos]
  done --> err{¿Hubo un error de archivo?}
  err -- sí --> two2[Código 2]
  err -- no --> sel{¿Alguna línea seleccionada?}
  sel -- sí --> zero2[Código 0]
  sel -- no --> one[Código 1]
```

### El contrato de esta etapa

- **`-q`:** no escribe nada en stdout, en ningún modo (`-qc`, `-ql` y `-qn`
  tampoco imprimen). En cuanto se selecciona la primera línea, termina con `0`
  sin abrir los operandos restantes; por eso, en `mygrep -q x a.txt falta.txt`,
  si `a.txt` coincide, nunca se informa que falta `falta.txt`.
- **`-q` sin línea seleccionada:** termina con `2` si hubo algún error de
  archivo y con `1` si no.
- **`-s`:** oculta los mensajes de errores de archivo: archivo inexistente,
  directorio sin `-r` y errores de lectura. **No cambia el código:** el error
  sigue contando y el resultado es `2`.
- **`-s` no oculta** los errores de uso (opción desconocida, falta el patrón)
  ni, más adelante, el aviso de archivo binario.
- **Precedencia completa:**
  1. error de uso o patrón inválido → `2`, sin leer entradas;
  2. con `-q`, la primera línea seleccionada → `0` inmediato;
  3. algún error de archivo → `2`;
  4. alguna línea seleccionada → `0`;
  5. si no → `1`.
- **Prioridad de modos:** `-q` > `-l` > `-c` > líneas.

### Ejemplos

Una coincidencia con `-q` gana a un error anterior (el mensaje sí se imprime,
porque el error ocurrió antes):

```sh
printf 'x\n' > a.txt
mygrep -q x falta.txt a.txt 2>err.txt && echo "exit=0"
cat err.txt
```

```text
exit=0
mygrep: falta.txt: No such file or directory
```

`-s` calla el mensaje, pero no el código:

```sh
printf 'x\n' > a.txt
mygrep -s x falta.txt a.txt 2>err.txt || echo "exit=$?"
cat err.txt
```

```text
a.txt:x
exit=2
```

### Casos límite

- `-qs` en un `if` distingue tres casos: encontrado (`0`), no encontrado (`1`)
  y archivo inexistente (`2`), sin imprimir nada.
- `-s -Y x` sigue siendo un error de uso con mensaje.
- `-q` con stdin: termina al encontrar la línea, aunque quede entrada sin leer.

### Cómo implementarlo

1. Cuando una línea se selecciona y `-q` está activo, vacía stdout (no habrá
   nada, pero mantén la costumbre) y termina con `0` en ese mismo momento.
2. Centraliza los errores de archivo en una función que marque "hubo error" y
   escriba el mensaje solo si no está `-s`.
3. Mantén el aviso de uso en un camino distinto: no pasa por esa función.

### Pruébalo en local

```sh
cat > s6.sh <<'EOF'
printf 'PermitRootLogin no\n' > sshd.conf
if mygrep -qs PasswordAuth sshd.conf; then echo "configurado"; else echo "estado=$?"; fi
if mygrep -qs PermitRootLogin otro.conf; then echo "configurado"; else echo "estado=$?"; fi
EOF
sh harness/run.sh < s6.sh
```

Esperado: `estado=1` y `estado=2`.

### Si una prueba falla

- **Aparece el mensaje de `falta.txt` después de una coincidencia con `-q`:**
  no terminaste en la primera línea seleccionada.
- **`-s` cambia el código a 0 o 1:** `-s` solo oculta el mensaje.
- **`-qc` imprime un número:** `-q` está por encima de todos los modos.
- **El error de uso desaparece con `-s`:** `-s` solo afecta a errores de archivo.

### Criterios de aceptación

- `quiet-match-exit-0`: `-q` no imprime nada y sale con 0 si hay coincidencia.
- `quiet-no-match-exit-1`: `-q` sin coincidencias sale con 1.
- `quiet-match-beats-earlier-error`: con `-q`, una coincidencia gana a un error
  previo.
- `quiet-stops-at-first-match`: `-q` se detiene en la primera coincidencia y no
  abre más archivos.
- `quiet-error-without-match-exits-2`: con `-q`, un error sin coincidencias sale
  con 2.
- `silent-hides-missing-file-message`: `-s` oculta el mensaje; el código sigue
  en 2.
- `silent-keeps-output-and-status`: `-s` conserva la salida normal y el código 2.
- `silent-hides-directory-message`: `-s` también oculta `Is a directory`.
- `silent-does-not-hide-usage-errors`: `-s` no oculta los errores de uso.
- `quiet-overrides-other-output`: `-q` suprime la salida de `-c`, `-l` y `-n`.
- `quiet-in-shell-condition`: `mygrep -qs` en un `if` distingue encontrado,
  ausente y error.
