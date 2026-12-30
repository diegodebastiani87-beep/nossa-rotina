package br.laremdia.app;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.security.SecureRandom;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Dados do widget: a lista de mercado (campo "mercado" da casa) e os compromissos da semana. Entra com o login do app, entregue uma vez
 * por LigarWidget, e obedece às mesmas regras do banco. Tudo é guardado no celular: marcar funciona sem internet e sobe depois.
 */
final class Casa {
    static final class Item {
        String id, n, un = "", obs = "", por = "", ed = ""; double q, ord; boolean ok;
        /** Quem adicionou ou, se alguém mudou nome, quantidade ou observação depois, quem editou por último. */
        String mexeu() { return ed.isEmpty() ? por : ed; }
    }
    static final class NoDia {
        String data, hora, titulo, quem;
        /** Quando acontece, em milissegundos (0 = sem hora). */
        long quando() { try { return hora.isEmpty() ? 0 : new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.ROOT).parse(data + " " + hora).getTime(); } catch (java.text.ParseException e) { return 0; } }
        /** De 1 hora antes até 15 minutos depois do horário. */
        boolean perto() { long f = quando() - System.currentTimeMillis(); return quando() > 0 && f <= ANTES && f > -DEPOIS; }
    }
    static final long ANTES = 60 * 60_000, DEPOIS = 15 * 60_000;

    static final String PREFS = "widget"; // fora do backup do Android: res/xml/backup.xml e backup_regras.xml
    // os mesmos valores públicos de app/src/data/firebase.ts; quem protege os dados são o login e as regras
    private static final String CHAVE = "AIzaSyA4p_kv3ttG5gEskMkCo7fTazcs6V9TP3g", BANCO = "projects/financas-casa-fd53a/databases/(default)/documents", CASA = BANCO + "/casas/diego-eliane-2025-x7k9", API = "https://firestore.googleapis.com/v1/";
    private static final Object REDE = new Object(), LOCAL = new Object();

    static final class Recusado extends IOException { final int codigo; Recusado(int c) { super("HTTP " + c); codigo = c; } }

    static SharedPreferences prefs(Context ctx) { return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
    static String eu(Context ctx) { return prefs(ctx).getString("quem", "Diego"); }
    static boolean ligado(Context ctx) { return prefs(ctx).contains("token"); }
    /** Hoje + n dias, em AAAA-MM-DD. */
    static String dia(int n) { java.util.Calendar c = java.util.Calendar.getInstance(); c.add(java.util.Calendar.DATE, n); return new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(c.getTime()); }

    // ===== leitura do que está guardado =====
    static List<Item> itens(Context ctx) {
        List<Item> l = new ArrayList<>();
        JSONObject m = objeto(prefs(ctx).getString("mercado", "{}"));
        for (String id : chaves(m)) {
            JSONObject o = m.optJSONObject(id);
            if (o == null || o.optString("n").isEmpty()) continue; // item apagado por um enquanto o outro marcava
            Item i = new Item();
            i.id = id; i.n = o.optString("n"); i.un = o.optString("un"); i.obs = o.optString("obs"); i.por = o.optString("por"); i.ed = o.optString("ed");
            i.q = o.optDouble("q", 0); if (!(i.q > 0)) i.q = 0;
            i.ord = o.optDouble("ord", 0); i.ok = o.optBoolean("ok");
            l.add(i);
        }
        Collections.sort(l, (a, b) -> a.ord != b.ord ? Double.compare(a.ord, b.ord) : a.id.compareTo(b.id));
        return l;
    }
    static List<Item> itens(Context ctx, boolean pegos) { List<Item> l = new ArrayList<>(); for (Item i : itens(ctx)) if (i.ok == pegos) l.add(i); return l; }
    static Item item(Context ctx, String id) { for (Item i : itens(ctx)) if (i.id.equals(id)) return i; return null; }
    static Item achar(Context ctx, String nome) { for (Item i : itens(ctx)) if (Produtos.chave(i.n).equals(Produtos.chave(nome))) return i; return null; }
    static Map<String, Integer> usos(Context ctx) {
        Map<String, Integer> r = new LinkedHashMap<>();
        JSONObject u = objeto(prefs(ctx).getString("usos", "{}"));
        for (String k : chaves(u)) { JSONObject o = u.optJSONObject(k); if (o != null && !o.optString("n").isEmpty()) r.put(o.optString("n"), o.optInt("c")); }
        return r;
    }
    /** Hoje e os 6 dias seguintes, em ordem (o que já ficou para trás não aparece). */
    static List<NoDia> semana(Context ctx) {
        List<NoDia> l = new ArrayList<>(); String h = dia(0);
        JSONArray a = lista(prefs(ctx).getString("dia", "[]"));
        for (int k = 0; k < a.length(); k++) { JSONObject o = a.optJSONObject(k); NoDia d = new NoDia(); d.data = o.optString("data"); d.hora = o.optString("hora"); d.titulo = o.optString("titulo"); d.quem = o.optString("quem"); if (d.data.compareTo(h) >= 0) l.add(d); }
        return l;
    }
    static List<NoDia> deHoje(Context ctx) { List<NoDia> l = new ArrayList<>(); String h = dia(0); for (NoDia d : semana(ctx)) if (d.data.equals(h)) l.add(d); return l; }

    // ===== mudanças: valem na hora no celular e entram na fila de envio =====
    static void marcar(Context ctx, String id, boolean ok) { mudar(ctx, id, campos("ok", ok)); }
    static void quantidade(Context ctx, String id, double q, String un) { mudar(ctx, id, campos("q", q > 0 ? q : JSONObject.NULL, "un", un, "ed", eu(ctx))); }
    static void renomear(Context ctx, String id, String n) { mudar(ctx, id, campos("n", n, "ed", eu(ctx))); }
    static void detalhes(Context ctx, String id, double q, String un, String obs) { mudar(ctx, id, campos("q", q > 0 ? q : JSONObject.NULL, "un", un, "obs", obs, "ed", eu(ctx))); }
    /** Inclui (ou devolve para a lista o que já estava nela). Devolve o aviso, se houver o que avisar. */
    static String incluir(Context ctx, String nome, Produtos.Texto t, String[] catalogo) {
        String certo = Produtos.nome(nome, catalogo, usos(ctx));
        Item ja = achar(ctx, certo);
        if (ja == null) { adicionar(ctx, certo, t.q, t.un); return null; }
        if (ja.ok) marcar(ctx, ja.id, false);
        if (ja.ok || t.q > 0) quantidade(ctx, ja.id, t.q, t.un);
        return ja.n + (ja.ok ? " voltou para a lista" : " já está na lista");
    }
    static void adicionar(Context ctx, String nome, double q, String un) {
        String abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
        SecureRandom s = new SecureRandom(); StringBuilder id = new StringBuilder();
        for (int k = 0; k < 20; k++) id.append(abc.charAt(s.nextInt(abc.length())));
        double ord = 0; for (Item i : itens(ctx)) ord = Math.max(ord, i.ord);
        mudar(ctx, id.toString(), campos("n", nome, "q", q > 0 ? q : JSONObject.NULL, "un", un, "obs", "", "por", eu(ctx), "ok", false, "ord", ord + 1));
    }
    static void tirar(Context ctx, String id) { mudar(ctx, id, null); }
    /** Desfazer: o item volta como estava. */
    static void repor(Context ctx, Item i) {
        JSONObject c = campos("n", i.n, "q", i.q > 0 ? i.q : JSONObject.NULL, "un", i.un, "obs", i.obs, "por", i.por, "ok", i.ok, "ord", i.ord);
        try { if (!i.ed.isEmpty()) c.put("ed", i.ed); } catch (JSONException e) { throw new IllegalStateException(e); }
        mudar(ctx, i.id, c);
    }
    static void ordenar(Context ctx, List<String> ids) {
        Map<String, JSONObject> m = new LinkedHashMap<>();
        int k = 0;
        for (String id : ids) m.put(id, campos("ord", ++k));
        for (Item i : itens(ctx)) if (!m.containsKey(i.id)) m.put(i.id, campos("ord", ++k)); // no carrinho: depois dos outros
        mudar(ctx, m);
    }
    private static void mudar(Context ctx, String id, JSONObject c) { Map<String, JSONObject> m = new LinkedHashMap<>(); m.put(id, c); mudar(ctx, m); }
    private static void mudar(Context ctx, Map<String, JSONObject> m) {
        synchronized (LOCAL) {
            try {
                JSONObject merc = objeto(prefs(ctx).getString("mercado", "{}")), novo = new JSONObject();
                JSONArray caminhos = new JSONArray();
                for (Map.Entry<String, JSONObject> e : m.entrySet()) {
                    String id = e.getKey(); JSONObject c = e.getValue();
                    if (c == null) { merc.remove(id); caminhos.put("mercado.`" + id + "`"); continue; } // na máscara sem valor = apaga
                    JSONObject i = merc.optJSONObject(id), v = new JSONObject();
                    if (i == null) merc.put(id, i = new JSONObject());
                    for (String k : chaves(c)) { i.put(k, c.get(k)); v.put(k, valor(c.get(k))); caminhos.put("mercado.`" + id + "`." + k); }
                    novo.put(id, mapa(v));
                }
                JSONObject w = new JSONObject()
                    .put("update", new JSONObject().put("name", CASA).put("fields", new JSONObject().put("mercado", mapa(novo))))
                    .put("updateMask", new JSONObject().put("fieldPaths", caminhos))
                    .put("currentDocument", new JSONObject().put("exists", true));
                JSONArray fila = lista(prefs(ctx).getString("fila", "[]")).put(w);
                prefs(ctx).edit().putString("mercado", merc.toString()).putString("fila", fila.toString()).commit();
            } catch (JSONException e) { throw new IllegalStateException(e); }
        }
    }

    // ===== conversa com o banco (nunca na tela: só em segundo plano) =====
    /** Confere o login recebido lendo a casa. Só troca o que estava guardado se esta conta tiver acesso. */
    static void ligar(Context ctx, String token, String quem) throws IOException, JSONException {
        synchronized (REDE) {
            JSONObject t = trocar(token);
            pedir("GET", API + CASA + "?mask.fieldPaths=mercado", t.getString("id_token"), null);
            synchronized (LOCAL) { prefs(ctx).edit().clear().putString("quem", quem).commit(); guardar(ctx, t); }
        }
        sincronizar(ctx);
    }
    static void desligar(Context ctx) { synchronized (LOCAL) { prefs(ctx).edit().clear().commit(); } }

    static void sincronizar(Context ctx) throws IOException, JSONException {
        synchronized (REDE) {
            if (!ligado(ctx)) return;
            String id = acesso(ctx);
            for (int volta = 0; volta < 4; volta++) {
                enviar(ctx, id);
                JSONObject f = pedir("GET", API + CASA + "?mask.fieldPaths=mercado&mask.fieldPaths=mercadoUsos", id, null).optJSONObject("fields");
                synchronized (LOCAL) {
                    if (!ligado(ctx)) return;
                    if (lista(prefs(ctx).getString("fila", "[]")).length() > 0) continue; // mexeram durante a leitura: envia antes de aceitar
                    prefs(ctx).edit().putString("mercado", doBanco(f, "mercado").toString()).putString("usos", doBanco(f, "mercadoUsos").toString()).commit();
                }
                break;
            }
            String de = dia(0), ate = dia(6), eu = CASA + "/pessoas/" + prefs(ctx).getString("uid", "");
            List<JSONObject> d = new ArrayList<>();
            for (String pai : new String[]{CASA, eu}) {
                for (JSONObject o : buscar(id, pai, "compromissos", de, ate)) if ("ativo".equals(o.optString("status"))) d.add(noDia(o, "Ambos".equals(o.optString("acompanha")) ? "os dois" : o.optString("acompanha")));
                for (JSONObject o : buscar(id, pai, "tarefas", de, ate)) if (!o.optBoolean("feito")) d.add(noDia(o, "tarefa"));
            }
            Collections.sort(d, (a, b) -> (a.optString("data") + a.optString("hora") + "~").compareTo(b.optString("data") + b.optString("hora") + "~")); // sem hora fica no fim
            synchronized (LOCAL) { if (ligado(ctx)) prefs(ctx).edit().putString("dia", new JSONArray(d).toString()).commit(); }
        }
    }
    private static JSONObject noDia(JSONObject o, String quem) throws JSONException { return new JSONObject().put("data", o.optString("data")).put("hora", o.optString("hora")).put("titulo", o.optString("titulo")).put("quem", quem); }

    private static void enviar(Context ctx, String id) throws IOException, JSONException {
        while (true) {
            JSONArray fila;
            synchronized (LOCAL) { fila = lista(prefs(ctx).getString("fila", "[]")); }
            if (fila.length() == 0) return;
            try { pedir("POST", API + BANCO + ":commit", id, new JSONObject().put("writes", new JSONArray().put(fila.get(0))).toString()); }
            catch (Recusado r) { if (r.codigo != 400) throw r; } // pedido inválido nunca vai passar: não pode travar os outros
            synchronized (LOCAL) {
                JSONArray agora = lista(prefs(ctx).getString("fila", "[]")), resto = new JSONArray();
                for (int k = 1; k < agora.length(); k++) resto.put(agora.get(k));
                prefs(ctx).edit().putString("fila", resto.toString()).commit();
            }
        }
    }

    private static List<JSONObject> buscar(String id, String pai, String colecao, String de, String ate) throws IOException, JSONException {
        JSONObject filtro = new JSONObject().put("compositeFilter", new JSONObject().put("op", "AND").put("filters", new JSONArray().put(data("GREATER_THAN_OR_EQUAL", de)).put(data("LESS_THAN_OR_EQUAL", ate))));
        JSONObject q = new JSONObject().put("structuredQuery", new JSONObject().put("from", new JSONArray().put(new JSONObject().put("collectionId", colecao))).put("where", filtro).put("limit", 60));
        JSONArray r = new JSONArray(texto("POST", API + pai + ":runQuery", id, q.toString(), "application/json"));
        List<JSONObject> l = new ArrayList<>();
        for (int k = 0; k < r.length(); k++) { JSONObject doc = r.getJSONObject(k).optJSONObject("document"); if (doc != null) l.add(simples(doc.optJSONObject("fields"))); }
        return l;
    }

    private static JSONObject data(String op, String v) throws JSONException { return new JSONObject().put("fieldFilter", new JSONObject().put("field", new JSONObject().put("fieldPath", "data")).put("op", op).put("value", valor(v))); }

    private static String acesso(Context ctx) throws IOException, JSONException {
        SharedPreferences p = prefs(ctx);
        if (System.currentTimeMillis() < p.getLong("ate", 0)) return p.getString("id", "");
        JSONObject t = trocar(p.getString("token", ""));
        synchronized (LOCAL) { if (ligado(ctx)) guardar(ctx, t); }
        return t.getString("id_token");
    }
    private static JSONObject trocar(String token) throws IOException, JSONException {
        return new JSONObject(texto("POST", "https://securetoken.googleapis.com/v1/token?key=" + CHAVE, null, "grant_type=refresh_token&refresh_token=" + URLEncoder.encode(token, "UTF-8"), "application/x-www-form-urlencoded"));
    }
    private static void guardar(Context ctx, JSONObject t) throws JSONException {
        prefs(ctx).edit().putString("token", t.getString("refresh_token")).putString("id", t.getString("id_token")).putString("uid", t.getString("user_id"))
            .putLong("ate", System.currentTimeMillis() + (t.getLong("expires_in") - 120) * 1000).commit();
    }

    private static JSONObject pedir(String metodo, String url, String id, String corpo) throws IOException, JSONException { return new JSONObject(texto(metodo, url, id, corpo, "application/json")); }
    private static String texto(String metodo, String url, String id, String corpo, String tipo) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        try {
            c.setConnectTimeout(8000); c.setReadTimeout(8000); c.setRequestMethod(metodo);
            if (id != null) c.setRequestProperty("Authorization", "Bearer " + id);
            if (corpo != null) { c.setDoOutput(true); c.setRequestProperty("Content-Type", tipo); c.getOutputStream().write(corpo.getBytes("UTF-8")); }
            int r = c.getResponseCode();
            if (r != 200) throw new Recusado(r);
            ByteArrayOutputStream b = new ByteArrayOutputStream(); byte[] p = new byte[8192];
            try (InputStream e = c.getInputStream()) { for (int n; (n = e.read(p)) > 0; ) b.write(p, 0, n); }
            return b.toString("UTF-8");
        } finally { c.disconnect(); }
    }

    // ===== formato do Firestore <-> JSON comum =====
    private static JSONObject mapa(JSONObject campos) throws JSONException { return new JSONObject().put("mapValue", new JSONObject().put("fields", campos)); }
    private static JSONObject valor(Object v) throws JSONException {
        JSONObject o = new JSONObject();
        if (v == JSONObject.NULL) return o.put("nullValue", JSONObject.NULL);
        if (v instanceof Boolean) return o.put("booleanValue", v);
        if (v instanceof Number) { double d = ((Number) v).doubleValue(); return d == Math.rint(d) ? o.put("integerValue", String.valueOf((long) d)) : o.put("doubleValue", d); }
        return o.put("stringValue", String.valueOf(v));
    }
    private static JSONObject simples(JSONObject campos) throws JSONException {
        JSONObject r = new JSONObject();
        if (campos == null) return r;
        for (String k : chaves(campos)) {
            JSONObject v = campos.getJSONObject(k);
            if (v.has("mapValue")) r.put(k, simples(v.getJSONObject("mapValue").optJSONObject("fields")));
            else if (v.has("integerValue")) r.put(k, Long.parseLong(v.getString("integerValue")));
            else for (String t : new String[]{"stringValue", "doubleValue", "booleanValue"}) if (v.has(t)) r.put(k, v.get(t));
        }
        return r;
    }
    private static JSONObject doBanco(JSONObject f, String campo) throws JSONException { JSONObject o = simples(f).optJSONObject(campo); return o == null ? new JSONObject() : o; }
    private static JSONObject campos(Object... kv) { JSONObject o = new JSONObject(); try { for (int k = 0; k < kv.length; k += 2) o.put((String) kv[k], kv[k + 1]); } catch (JSONException e) { throw new IllegalStateException(e); } return o; }
    private static List<String> chaves(JSONObject o) { List<String> l = new ArrayList<>(); for (java.util.Iterator<String> i = o.keys(); i.hasNext(); ) l.add(i.next()); return l; }
    private static JSONObject objeto(String s) { try { return new JSONObject(s); } catch (JSONException e) { return new JSONObject(); } }
    private static JSONArray lista(String s) { try { return new JSONArray(s); } catch (JSONException e) { return new JSONArray(); } }
}
