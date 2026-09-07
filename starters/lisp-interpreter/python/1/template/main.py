"""Punto de entrada del proyecto."""

import sys


def solve(source: str) -> str:
    """Implementa aquí la capacidad de la etapa actual."""
    del source
    raise NotImplementedError("implementa la capacidad de la etapa actual")


def main() -> None:
    try:
        print(solve(sys.stdin.read()))
    except (ValueError, NotImplementedError) as error:
        print(f"error: {error}", file=sys.stderr)
        raise SystemExit(1) from error


if __name__ == "__main__":
    main()
