"""Punto de entrada del parser de JSON."""

import sys


def parse_json(source: str) -> str:
    """Parsea `source` y devuelve su representación JSON normalizada."""
    raise NotImplementedError("implementa parse_json")


def main() -> None:
    source = sys.stdin.read()
    try:
        print(parse_json(source))
    except (ValueError, NotImplementedError) as error:
        print(f"error: {error}", file=sys.stderr)
        raise SystemExit(1) from error


if __name__ == "__main__":
    main()
