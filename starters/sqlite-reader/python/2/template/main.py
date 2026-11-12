"""mysqlite: un lector de archivos SQLite 3 escrito desde cero.

    mysqlite <archivo-de-base-de-datos> <comando>

<comando> es un solo argumento: un comando con punto (".dbinfo", ".page 2",
...) o una sentencia SQL ("SELECT COUNT(*) FROM t"). La salida va a stdout,
una línea por resultado. Ante cualquier error, escribe "error: <mensaje>" en
stderr, nada en stdout, y termina con 1.

Usa solo la biblioteca estándar. No uses el módulo sqlite3 ni otra biblioteca
de SQLite: el objetivo es decodificar tú el formato.
"""

import sys


class MySqliteError(Exception):
    """Error que se informa como «error: <mensaje>» con código de salida 1."""


def dbinfo(db: bytes) -> list[str]:
    raise MySqliteError("implementa .dbinfo")


def page(db: bytes, args: list[str]) -> list[str]:
    raise MySqliteError("implementa .page")


def cells(db: bytes, args: list[str]) -> list[str]:
    raise MySqliteError("implementa .cells")


def records(db: bytes, args: list[str]) -> list[str]:
    raise MySqliteError("implementa .records")


def tables(db: bytes) -> list[str]:
    raise MySqliteError("implementa .tables")


def schema(db: bytes) -> list[str]:
    raise MySqliteError("implementa .schema")


def query(db: bytes, sql: str) -> list[str]:
    raise MySqliteError("implementa las consultas SQL")


def run(args: list[str]) -> list[str]:
    if len(args) != 2:
        raise MySqliteError("usage: mysqlite <database-file> <command>")
    path, command = args
    try:
        with open(path, "rb") as handle:
            db = handle.read()
    except OSError:
        raise MySqliteError(f"cannot open {path}") from None
    if not command.startswith("."):
        return query(db, command)
    words = command.split()
    name, rest = words[0], words[1:]
    if name == ".dbinfo":
        return dbinfo(db)
    if name == ".page":
        return page(db, rest)
    if name == ".cells":
        return cells(db, rest)
    if name == ".records":
        return records(db, rest)
    if name == ".tables":
        return tables(db)
    if name == ".schema":
        return schema(db)
    raise MySqliteError(f"unknown command: {name}")


def main() -> None:
    try:
        lines = run(sys.argv[1:])
    except MySqliteError as error:
        print(f"error: {error}", file=sys.stderr)
        raise SystemExit(1) from None
    # Escribe bytes UTF-8 sin depender del locale (el arnés usa LC_ALL=C).
    sys.stdout.buffer.write("".join(line + "\n" for line in lines).encode("utf-8"))


if __name__ == "__main__":
    main()
