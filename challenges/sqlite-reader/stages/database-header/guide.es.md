## La cabecera: los primeros 100 bytes

En este proyecto construyes `mysqlite`, una herramienta de línea de comandos que lee archivos [SQLite 3](https://www.sqlite.org/fileformat2.html "Especificación oficial del formato de archivo de SQLite") reales sin usar ninguna biblioteca de SQLite. Al terminar, podrá listar tablas, ejecutar `SELECT` con `WHERE` y usar índices. En esta primera etapa abres el archivo, compruebas que de verdad es una base de datos SQLite y muestras los campos de su cabecera con `.dbinfo`.

### Cómo se ejecuta tu programa

Tu programa recibe exactamente **dos argumentos**:

```text
mysqlite <archivo-de-base-de-datos> <comando>
```

`<comando>` es **un solo argumento**: un comando con punto (`.dbinfo`, `.page 2`, …) o una sentencia SQL (`SELECT COUNT(*) FROM notes`). Como en `sqlite3`, si el comando tiene espacios se escribe entre comillas: `mysqlite notes.db '.page 2'`.

Las pruebas no te pasan un archivo: cada prueba envía un **escenario**, un script POSIX `sh` que escribe los bytes de una base de datos real con `printf` (escapes octales como `\000`) y después ejecuta tu programa. Las bases se generaron con el módulo `sqlite3` de Python; la función `z` escribe rachas de ceros con `dd` para que el escenario sea corto. Así empieza la primera prueba:

```sh
z() { dd if=/dev/zero bs="$1" count=1 2>/dev/null; }
# notes.db: 2 pages of 4096 bytes, made with Python's sqlite3 (SQLite 3.45.1)
#   notes(id INTEGER PRIMARY KEY, title TEXT NOT NULL, body TEXT): 3 rows
{
printf 'SQLite format 3\000\020\000\001\001\000@  \000\000\000\004\000\000\000'
printf '\002\000\000\000\000\000\000\000\000\000\000\000\001\000\000\000\004\000'
...
z 3887
...
} > notes.db
mysqlite notes.db .dbinfo
```

El arnés `harness/run.sh` de tu starter crea un directorio temporal vacío, pone tu programa en el `PATH` con el nombre `mysqlite`, fija `LC_ALL=C`, ejecuta el escenario con `sh -e` (se detiene en el primer comando que falle) y lo borra al final. La prueba compara byte a byte lo que el escenario escribe en stdout, busca un texto en stderr y revisa el código de salida. No modifiques el arnés.

El starter ya lee los dos argumentos, carga el archivo en memoria, informa `error: usage: …`, `error: cannot open …` y `error: unknown command: …`, y reparte cada comando a una función vacía que termina con `error: implementa …`. Por eso **todas las pruebas que esperan una salida fallan al principio**: es intencional.

### Reglas que valen para todo el proyecto

- Cada línea de salida termina en `\n`; no hay espacios al final ni líneas extra.
- Ante un error: una línea `error: <mensaje>` en **stderr**, **nada** en stdout y código de salida **1**. Sin error, código **0**.
- El orden de las comprobaciones es: número de argumentos → abrir el archivo → validar la cabecera → ejecutar el comando.
- La salida es UTF-8. Los comandos de las pruebas solo usan caracteres ASCII; los datos de las bases pueden tener cualquier texto UTF-8.
- Solo biblioteca estándar. No uses drivers ni bibliotecas de SQLite (en Python, tampoco el módulo `sqlite3`): el objetivo es decodificar tú el formato.

### Modelo mental: un archivo hecho de páginas

Un archivo SQLite es una secuencia de **páginas** del mismo tamaño. La página 1 empieza en el byte 0 y sus primeros 100 bytes son la [cabecera de la base](https://www.sqlite.org/fileformat2.html#the_database_header "Tabla oficial de los 100 bytes de la cabecera y su significado"). Todos los enteros de la cabecera son **big-endian y sin signo**: el byte más significativo va primero.

| Offset | Bytes | Campo                                          | Línea de `.dbinfo`          |
| -----: | ----: | ---------------------------------------------- | --------------------------- |
|      0 |    16 | firma `SQLite format 3` seguida de un byte `0` | (validación)                |
|     16 |     2 | tamaño de página; el valor 1 significa 65536   | `page size`                 |
|     18 |     1 | versión de escritura (1 rollback, 2 WAL)       | `write format`              |
|     19 |     1 | versión de lectura                             | `read format`               |
|     20 |     1 | bytes reservados al final de cada página       | `reserved bytes`            |
|     24 |     4 | contador de cambios del archivo                | `file change counter`       |
|     28 |     4 | tamaño de la base en páginas                   | `page count` (ver abajo)    |
|     32 |     4 | primera página troncal de la lista libre       | `first freelist trunk page` |
|     36 |     4 | total de páginas en la lista libre             | `freelist pages`            |
|     40 |     4 | cookie del esquema                             | `schema cookie`             |
|     44 |     4 | número de formato del esquema                  | `schema format`             |
|     56 |     4 | codificación de texto: 1, 2 o 3                | `text encoding`             |
|     60 |     4 | versión del usuario (`PRAGMA user_version`)    | `user version`              |
|     68 |     4 | id de aplicación (`PRAGMA application_id`)     | `application id`            |
|     92 |     4 | número «version-valid-for»                     | (regla de `page count`)     |
|     96 |     4 | versión de SQLite que escribió el archivo      | `sqlite version`            |

Dos campos necesitan una regla:

- **Tamaño de página.** Es una potencia de dos entre 512 y 32768, o el valor especial `1`, que significa [65536](https://www.sqlite.org/fileformat2.html#page_size "El campo de 2 bytes no cabe 65536, por eso se guarda 1").
- **Número de páginas.** El valor de los bytes 28–31 [solo es válido](https://www.sqlite.org/fileformat2.html#in_header_database_size "Condiciones para confiar en el tamaño guardado en la cabecera") si no es cero **y** el contador de cambios (24–27) es igual a «version-valid-for» (92–95). Si no, el número de páginas es `tamaño del archivo / tamaño de página` (división entera).

### El contrato de `.dbinfo`

`.dbinfo` imprime estas 14 líneas, en este orden, con el formato `nombre: valor` (dos puntos y un espacio). Los números se escriben en decimal, sin ceros a la izquierda. Para `notes.db`:

```text
page size: 4096
write format: 1
read format: 1
reserved bytes: 0
file change counter: 4
page count: 2
first freelist trunk page: 0
freelist pages: 0
schema cookie: 1
schema format: 4
text encoding: utf-8
user version: 0
application id: 0
sqlite version: 3045001
```

`text encoding` muestra `utf-8` para 1, `utf-16le` para 2 y `utf-16be` para 3 ([codificación](https://www.sqlite.org/fileformat2.html#text_encoding "Codificación de todo el texto de la base")). `sqlite version` es el número tal como está guardado: `3045001` es SQLite 3.45.1.

### Validación y errores de esta etapa

| Situación                                                    | stderr contiene                                    |
| ------------------------------------------------------------ | -------------------------------------------------- |
| menos de 100 bytes o firma distinta                          | `error: file is not a database`                    |
| tamaño de página que no es potencia de dos entre 512 y 65536 | `error: file is not a database`                    |
| el archivo no existe o no se puede leer                      | `error: cannot open <archivo>`                     |
| comando con punto desconocido                                | `error: unknown command: <comando>`                |
| no hay exactamente dos argumentos                            | `error: usage: mysqlite <database-file> <command>` |

Valida la cabecera para **cualquier** comando, no solo para `.dbinfo`: las etapas siguientes dependen de esos valores.

### Cómo implementarlo

1. Escribe dos ayudantes para leer enteros big-endian sin signo de 1, 2 y 4 bytes en un offset ([decodificar big-endian](ref:big-endian "Funciones de tu lenguaje para leer enteros con un orden de bytes dado")). En Java los `byte` tienen signo: usa `b & 0xFF` y guarda los campos de 4 bytes en un `long`.
2. Valida longitud, firma y tamaño de página; traduce `1` a 65536.
3. Guarda en una estructura propia lo que usarán las etapas siguientes: tamaño de página, bytes reservados (el **tamaño útil** de cada página es `tamaño - reservados`) y número de páginas.
4. Construye las 14 líneas y devuélvelas; el starter ya las imprime.

El starter lee el archivo completo con [la función de tu lenguaje](ref:read-file "Leer un archivo binario completo en memoria"). Las bases de las pruebas son pequeñas; un lector real leería solo las páginas que necesita, pero no es obligatorio aquí.

### Cómo probar localmente

Crea una base propia con la CLI `sqlite3` o con Python, y ejecuta tu programa directamente:

```sh
sqlite3 demo.db "PRAGMA page_size=1024; CREATE TABLE t(x); INSERT INTO t VALUES (1);"
# o bien: python3 -c "import sqlite3; c=sqlite3.connect('demo.db'); c.execute('PRAGMA page_size=1024'); c.execute('CREATE TABLE t(x)'); c.commit()"

./.shipcode/mysqlite demo.db .dbinfo                 # Go, después de go build -o .shipcode/mysqlite .
python3 main.py demo.db .dbinfo                      # Python
java -cp .shipcode/build Main demo.db .dbinfo        # Java, después de javac -d .shipcode/build src/*.java
```

Para repetir una prueba, copia su escenario a `escenario.sh` y ejecútalo con el arnés desde la raíz del proyecto (después del build): `sh harness/run.sh < escenario.sh`. Para quedarte con la base del escenario y examinarla, quita las líneas que llaman a tu programa:

```sh
mkdir -p pruebas && sed '/^mysqlite/d' escenario.sh > pruebas/fixture.sh && (cd pruebas && sh fixture.sh)
```

Después ejecuta `shipcode test`; cuando pase, `shipcode submit`.

### Depuración

- `page size: 16` en lugar de `4096`: estás leyendo un solo byte o en little-endian.
- `page size: 1` en la prueba de 65536: falta el caso especial.
- `page count: 999` en la prueba de respaldo: usaste el campo 28–31 sin comprobar el contador de cambios.
- Números negativos o enormes en Java: un `byte` se convirtió con signo; enmascara con `& 0xFF`.
- `error: implementa .dbinfo`: aún no reemplazas la función del starter.

### Criterios de aceptación

- ✅ Muestra la cabecera de una base con páginas de 4096 bytes.
- ✅ Lee formatos WAL, `user_version` y `application_id` en sus offsets.
- ✅ Interpreta el valor 1 del tamaño de página como 65536.
- ✅ Informa la primera página troncal y el total de la lista libre.
- ✅ Nombra la codificación UTF-16le.
- ✅ Informa los bytes reservados al final de cada página.
- ✅ Calcula el número de páginas con el tamaño del archivo si el de la cabecera no es válido.
- ✅ Rechaza un archivo de texto con `error: file is not a database`.
- ✅ Rechaza un archivo de menos de 100 bytes.
- ✅ Rechaza un tamaño de página que no es potencia de dos.
- ✅ Informa `error: cannot open missing.db` si el archivo no existe.
- ✅ Rechaza un comando con punto desconocido.
- ✅ Exige exactamente dos argumentos y muestra el uso.
