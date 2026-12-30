package br.laremdia.app;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Nomes, quantidades e sugestões da lista de mercado. Mesmas regras de app/src/lib/mercado.ts (sem Android, para testar no computador). */
final class Produtos {
    static final class Texto { String n; double q; String un = ""; }
    private static final class P { String n; int c; int nota; P(String n, int c) { this.n = n; this.c = c; } }

    private static final String UN = "(kg|g|l|lt|litros?|ml|un|cx|caixas?|pct|pacotes?|dz|d[uú]zias?)", NUM = "(\\d+(?:[.,]\\d+)?)";
    private static final int F = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE;
    private static final Pattern ANTES = Pattern.compile("^" + NUM + " ?(?:" + UN + " )?(?:de )?(.+)$", F), DEPOIS = Pattern.compile("^(.+?) " + NUM + " ?" + UN + "?$", F);

    static String sem(String s) { return Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("[\\u0300-\\u036f]", "").toLowerCase(Locale.ROOT).trim().replaceAll("\\s+", " "); }

    /** Sem acento e no singular: ovo = Ovos, limões = Limão. */
    static String chave(String s) {
        StringBuilder b = new StringBuilder();
        for (String w : sem(s).split(" ")) b.append(b.length() > 0 ? " " : "").append(w.replaceAll("oes$", "ao").replaceAll("ns$", "m").replaceAll("([aeiou])s$", "$1"));
        return b.toString();
    }

    /** "2 leite", "arroz 5kg", "1,5 kg de carne" → nome e quantidade (q = 0: sem quantidade). */
    static Texto ler(String texto) {
        Texto r = new Texto();
        r.n = texto.trim().replaceAll("\\s+", " ");
        Matcher a = ANTES.matcher(r.n), d = DEPOIS.matcher(r.n);
        String q, un;
        if (a.matches() && sem(a.group(3)).matches(".*[a-z].*")) { q = a.group(1); un = a.group(2); r.n = a.group(3); }
        else if (d.matches()) { q = d.group(2); un = d.group(3); r.n = d.group(1); }
        else return r;
        r.q = Double.parseDouble(q.replace(',', '.'));
        String x = un == null ? "" : un.toLowerCase(Locale.ROOT);
        r.un = x.startsWith("l") ? "L" : x.startsWith("c") ? "cx" : x.startsWith("p") ? "pct" : x.startsWith("d") ? "dz" : x.equals("un") ? "" : x;
        return r;
    }

    /** O que a casa já comprou vale mais que o catálogo. usos: nome → vezes. */
    private static Map<String, P> conhecidos(String[] catalogo, Map<String, Integer> usos) {
        Map<String, P> m = new LinkedHashMap<>();
        for (String n : catalogo) m.put(chave(n), new P(n, 0));
        for (Map.Entry<String, Integer> u : usos.entrySet()) { String k = chave(u.getKey()); P p = m.get(k); m.put(k, new P(p != null ? p.n : u.getKey(), u.getValue())); }
        return m;
    }

    static String nome(String n, String[] catalogo, Map<String, Integer> usos) {
        P p = conhecidos(catalogo, usos).get(chave(n));
        String t = n.trim();
        return p != null ? p.n : t.substring(0, 1).toUpperCase(new Locale("pt", "BR")) + t.substring(1);
    }

    static List<String> sugerir(String texto, String[] catalogo, Map<String, Integer> usos, int max) {
        String b = sem(texto), k = chave(texto);
        List<P> l = new ArrayList<>();
        if (b.isEmpty()) return new ArrayList<>();
        for (Map.Entry<String, P> e : conhecidos(catalogo, usos).entrySet()) {
            P p = e.getValue(); String s = sem(p.n);
            p.nota = e.getKey().equals(k) ? 0 : s.startsWith(b) || e.getKey().startsWith(k) ? 1 : (" " + s.replace('-', ' ')).contains(" " + b) ? 2 : b.length() > 2 && s.contains(b) ? 3 : 9;
            if (p.nota < 9) l.add(p);
        }
        Collections.sort(l, (x, y) -> x.nota != y.nota ? x.nota - y.nota : x.c != y.c ? y.c - x.c : sem(x.n).compareTo(sem(y.n)));
        List<String> r = new ArrayList<>();
        for (P p : l) if (r.size() < max) r.add(p.n);
        return r;
    }

    static String numero(double q) { return q == Math.rint(q) ? String.valueOf((long) q) : String.valueOf(Math.round(q * 1000) / 1000.0).replace('.', ','); }
    static String quantidade(double q, String un) { return q > 0 ? numero(q) + " " + (un.isEmpty() ? "un" : un) : ""; }
    static String itens(int n) { return n == 1 ? "1 item" : n + " itens"; }
}
