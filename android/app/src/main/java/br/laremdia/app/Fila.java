package br.laremdia.app;

import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.List;

/**
 * Compras avisadas pelo banco que ainda podem ser lançadas ("Para lançar"). Ficam guardadas só no celular, mesmo que o aviso
 * seja fechado, e são entregues ao app quando ele abre. O app reconhece cada uma pelo id e sabe quais já foram lançadas ou ignoradas.
 * Uma linha por compra: id, quando (ms), entregue (0/1) e os dados no formato do endereço. Java puro, para testar no computador.
 */
public final class Fila {
    static final int MAXIMO = 20;
    static final long VALIDADE_MS = 7L * 24 * 60 * 60 * 1000;

    private Fila() {}

    private static List<String[]> ler(String fila, long agora) {
        List<String[]> l = new ArrayList<>();
        if (fila == null) return l;
        for (String linha : fila.split("\n")) {
            String[] c = linha.split("\t");
            if (c.length != 4) continue;
            try { if (agora - Long.parseLong(c[1]) <= VALIDADE_MS) l.add(c); } catch (NumberFormatException estragada) { /* pula */ }
        }
        return l;
    }

    private static String gravar(List<String[]> l) {
        StringBuilder s = new StringBuilder();
        for (String[] c : l) { if (s.length() > 0) s.append('\n'); s.append(c[0]).append('\t').append(c[1]).append('\t').append(c[2]).append('\t').append(c[3]); }
        return s.toString();
    }

    /** Guarda a compra; se já está na fila (banco e carteira avisaram a mesma), fica com os dados mais completos. */
    public static String guardar(String fila, String id, long quando, String dados, long agora) {
        List<String[]> l = ler(fila, agora);
        for (String[] c : l) if (c[0].equals(id)) {
            if (!c[3].equals(dados)) { c[2] = "0"; c[3] = dados; }
            return gravar(l);
        }
        l.add(new String[]{id, String.valueOf(quando), "0", dados});
        while (l.size() > MAXIMO) l.remove(0);
        return gravar(l);
    }

    public static boolean temNova(String fila, long agora) {
        for (String[] c : ler(fila, agora)) if (c[2].equals("0")) return true;
        return false;
    }

    public static String marcarEntregues(String fila, long agora) {
        List<String[]> l = ler(fila, agora);
        for (String[] c : l) c[2] = "1";
        return gravar(l);
    }

    /** Fim do endereço com todas as compras da semana: "#para-lancar?p=...&p=...", ou vazio. */
    public static String endereco(String fila, long agora) {
        StringBuilder s = new StringBuilder();
        for (String[] c : ler(fila, agora)) {
            try { s.append(s.length() == 0 ? "#para-lancar?p=" : "&p=").append(URLEncoder.encode(c[3], "UTF-8")); } catch (Exception semUtf8) { /* não acontece */ }
        }
        return s.toString();
    }
}
