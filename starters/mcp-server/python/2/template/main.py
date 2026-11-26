import sys


def handle_line(line: str) -> str | None:
    del line
    raise NotImplementedError("implementa la capacidad de la etapa actual")


def main() -> None:
    for line in sys.stdin:
        if not line.strip():
            continue
        response = handle_line(line)
        if response is not None:
            # Un cliente MCP real mantiene stdin abierto y espera esta respuesta.
            print(response, flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"error: {error}", file=sys.stderr)
        raise SystemExit(1)
