// Cliente BitTorrent de Shipcode.
//
// El arnés (harness/run.sh) pone este programa en el PATH como `bt` y lo
// ejecuta desde los escenarios de prueba. Cada etapa del proyecto completa uno
// de estos comandos; mientras no los implementes, fallan a propósito.
//
// Contrato común: la salida útil va a stdout; ante cualquier error escribe en
// stderr un mensaje que empiece con "error:", no escribas nada en stdout y
// termina con código 1. Puedes añadir más archivos .java dentro de src/.

public final class Main {
    private Main() {}

    /** Error que se informa con "error: ..." y código de salida 1. */
    static final class BtException extends Exception {
        BtException(String message) {
            super(message);
        }
    }

    /** bt decode: lee un valor bencode de stdin e imprime su representación. */
    static void decode(String[] args) throws Exception {
        throw new BtException("implementa el comando decode (etapas bencode-scalars y bencode-containers)");
    }

    /** bt info ARCHIVO.torrent: imprime los metadatos y el info hash. */
    static void info(String[] args) throws Exception {
        throw new BtException("implementa el comando info (etapa torrent-metadata)");
    }

    /** bt peers ARCHIVO.torrent: consulta al tracker e imprime los pares. */
    static void peers(String[] args) throws Exception {
        throw new BtException("implementa el comando peers (etapas tracker-request y compact-peers)");
    }

    /** bt handshake ARCHIVO.torrent IP:PUERTO: saluda a un par e imprime su peer id. */
    static void handshake(String[] args) throws Exception {
        throw new BtException("implementa el comando handshake (etapa peer-handshake)");
    }

    /** bt piece ARCHIVO.torrent IP:PUERTO ÍNDICE SALIDA: descarga y verifica una pieza. */
    static void piece(String[] args) throws Exception {
        throw new BtException("implementa el comando piece (etapas message-framing a piece-download)");
    }

    /** bt download ARCHIVO.torrent SALIDA: descarga el archivo completo. */
    static void download(String[] args) throws Exception {
        throw new BtException("implementa el comando download (etapas file-assembly a retries-and-integrity)");
    }

    public static void main(String[] args) {
        if (args.length == 0) {
            System.err.println("error: uso: bt decode | info | peers | handshake | piece | download");
            System.exit(1);
        }
        String[] rest = java.util.Arrays.copyOfRange(args, 1, args.length);
        try {
            switch (args[0]) {
                case "decode" -> decode(rest);
                case "info" -> info(rest);
                case "peers" -> peers(rest);
                case "handshake" -> handshake(rest);
                case "piece" -> piece(rest);
                case "download" -> download(rest);
                default -> throw new BtException("comando desconocido: " + args[0]);
            }
        } catch (Exception error) {
            System.err.println("error: " + error.getMessage());
            System.exit(1);
        }
        System.out.flush();
    }
}
