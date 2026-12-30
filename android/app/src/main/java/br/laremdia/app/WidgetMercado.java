package br.laremdia.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;

import java.util.List;

/** Widget "Mercado e dia": a barra Novo (gasto, compromisso ou tarefa), os compromissos de hoje, a lista e, no rodapé, o carrinho com o Concluir. */
public class WidgetMercado extends AppWidgetProvider {
    static final String VER = "br.laremdia.app.VER", ATUALIZAR = "br.laremdia.app.ATUALIZAR", PINTAR = "br.laremdia.app.PINTAR";
    private static final int[] LINHA = {R.id.dia1, R.id.dia2, R.id.dia3}, HORA = {R.id.hora1, R.id.hora2, R.id.hora3}, TITULO = {R.id.titulo1, R.id.titulo2, R.id.titulo3}, QUEM = {R.id.quem1, R.id.quem2, R.id.quem3};

    @Override
    public void onUpdate(Context ctx, AppWidgetManager g, int[] ids) { pintar(ctx); Sincronizar.deTempoEmTempo(ctx); atualizar(ctx); }
    /** Tirou o último widget da tela: o acesso guardado sai do celular. */
    @Override
    public void onDisabled(Context ctx) { Sincronizar.parar(ctx); ((AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE)).cancel(aviso(ctx, PINTAR)); Casa.desligar(ctx); }

    /** Mudou de tamanho: refaz a conta do espaço em branco. */
    @Override
    public void onAppWidgetOptionsChanged(Context ctx, AppWidgetManager g, int id, android.os.Bundle o) { pintar(ctx); }

    @Override
    public void onReceive(Context ctx, Intent i) {
        String a = i.getAction();
        if (PINTAR.equals(a)) { pintar(ctx); return; // chegou a hora de destacar (ou de tirar o destaque)
        } else if (VER.equals(a)) {
            Casa.prefs(ctx).edit().putBoolean("ver", !Casa.prefs(ctx).getBoolean("ver", false)).commit();
            pintar(ctx); return;
        } else if (!ATUALIZAR.equals(a)) { super.onReceive(ctx, i); return; }
        pintar(ctx); atualizar(ctx);
    }
    private void atualizar(Context ctx) { PendingResult r = goAsync(); Sincronizar.ja(ctx, r == null ? null : r::finish); }

    static void pintar(Context ctx) {
        AppWidgetManager g = AppWidgetManager.getInstance(ctx);
        int[] ids = g.getAppWidgetIds(new ComponentName(ctx, WidgetMercado.class));
        if (ids.length == 0) return;
        for (int id : ids) g.updateAppWidget(id, desenhar(ctx, id));
        g.notifyAppWidgetViewDataChanged(ids, R.id.lista);
        despertar(ctx);
    }

    /** Marca o próximo momento em que o destaque muda. Sem despertar o celular; o Android pode atrasar alguns minutos. */
    private static void despertar(Context ctx) {
        long agora = System.currentTimeMillis(), prox = Long.MAX_VALUE;
        for (Casa.NoDia d : Casa.semana(ctx)) for (long t : new long[]{d.quando() - Casa.ANTES, d.quando() + Casa.DEPOIS}) if (d.quando() > 0 && t > agora) prox = Math.min(prox, t);
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (prox == Long.MAX_VALUE) am.cancel(aviso(ctx, PINTAR)); else am.set(AlarmManager.RTC, prox + 1000, aviso(ctx, PINTAR));
    }

    private static RemoteViews desenhar(Context ctx, int id) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_mercado);
        boolean ligado = Casa.ligado(ctx);
        v.setViewVisibility(R.id.ligado, ligado ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.desligado, ligado ? View.GONE : View.VISIBLE);
        v.setOnClickPendingIntent(R.id.desligado, site(ctx, "?w=1#inicio"));
        if (!ligado) return v;

        List<Casa.NoDia> dia = Casa.deHoje(ctx);
        int total = dia.size();
        while (dia.size() > LINHA.length && dia.get(0).quando() > 0 && dia.get(0).quando() + Casa.DEPOIS < System.currentTimeMillis()) dia.remove(0); // só cabem 3: o que já passou sai primeiro
        for (int k = 0; k < LINHA.length; k++) {
            boolean tem = k < dia.size();
            v.setViewVisibility(LINHA[k], tem ? View.VISIBLE : View.GONE);
            if (!tem) continue;
            Casa.NoDia d = dia.get(k);
            v.setTextViewText(HORA[k], d.hora.isEmpty() ? "hoje" : d.hora); v.setTextViewText(TITULO[k], d.titulo);
            boolean perto = d.perto();
            v.setTextViewText(QUEM[k], perto ? "em breve · " + d.quem : d.quem);
            v.setInt(LINHA[k], "setBackgroundResource", perto ? R.drawable.w_perto : 0);
            v.setTextColor(HORA[k], cor(ctx, perto ? R.color.w_ambar : R.color.w_roxo)); v.setTextColor(QUEM[k], cor(ctx, perto ? R.color.w_ambar : R.color.w_fraco));
        }
        v.setTextViewText(R.id.hoje, (total == 0 ? "Nada hoje" : total + " hoje") + " · Ver mais ›");
        v.setViewVisibility(R.id.dia, total == 0 ? View.GONE : View.VISIBLE);
        v.setOnClickPendingIntent(R.id.dia, site(ctx, "#agenda"));
        v.setOnClickPendingIntent(R.id.mais, janela(ctx, Semana.class));
        v.setOnClickPendingIntent(R.id.novo, janela(ctx, Novo.class));
        v.setOnClickPendingIntent(R.id.novo_gasto, site(ctx, Novo.GASTO)); v.setOnClickPendingIntent(R.id.novo_compromisso, site(ctx, Novo.COMPROMISSO)); v.setOnClickPendingIntent(R.id.novo_tarefa, site(ctx, Novo.TAREFA));

        int pegos = Casa.itens(ctx, true).size(), falta = Casa.itens(ctx, false).size();
        boolean ver = vendoCarrinho(ctx);
        v.setTextViewText(R.id.conta, Produtos.itens(falta));
        v.setOnClickPendingIntent(R.id.mercado, site(ctx, "#mercado"));
        v.setOnClickPendingIntent(R.id.atualizar, aviso(ctx, ATUALIZAR));

        Intent s = new Intent(ctx, ListaMercado.class).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
        s.setData(Uri.parse(s.toUri(Intent.URI_INTENT_SCHEME)));
        v.setRemoteAdapter(R.id.lista, s);
        // cada linha completa este pedido com o que fazer (Toque.java), por isso precisa ser "mutável"
        v.setPendingIntentTemplate(R.id.lista, PendingIntent.getActivity(ctx, 1, new Intent(ctx, Toque.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION),
            PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)));

        v.setViewVisibility(R.id.pe, pegos > 0 ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.carrinho, pegos == 0 ? "" : ver ? "Voltar para a lista" : "No carrinho (" + pegos + ")");
        v.setTextViewCompoundDrawablesRelative(R.id.carrinho, ver ? R.drawable.baixo : R.drawable.cima, 0, 0, 0);
        v.setOnClickPendingIntent(R.id.carrinho, aviso(ctx, VER));
        v.setOnClickPendingIntent(R.id.concluir, site(ctx, "#lancar?fechar=1&mercado=1"));
        return v;
    }
    @SuppressWarnings("deprecation") private static int cor(Context ctx, int id) { return ctx.getResources().getColor(id); }
    /** O widget está na tela, mas ainda sem o login do app. */
    static boolean faltaLigar(Context ctx) { return !Casa.ligado(ctx) && AppWidgetManager.getInstance(ctx).getAppWidgetIds(new ComponentName(ctx, WidgetMercado.class)).length > 0; }
    /** Quantas linhas em branco cabem depois da lista, para o toque ali também abrir a lista (alturas em dp do widget_mercado.xml). */
    static int sobra(Context ctx, int id, int itens) {
        int alt = AppWidgetManager.getInstance(ctx).getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0), dia = Math.min(LINHA.length, Casa.deHoje(ctx).size());
        int usado = 76 + 57 + (dia > 0 ? 12 + 30 * dia : 0) + 58 + (Casa.itens(ctx, true).isEmpty() ? 0 : 58) + itens * 46 + 54;
        return Math.max(0, Math.min(12, (alt - usado) / 46));
    }
    static boolean vendoCarrinho(Context ctx) { return Casa.prefs(ctx).getBoolean("ver", false) && !Casa.itens(ctx, true).isEmpty(); }

    private static final int FIXO = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
    private static PendingIntent site(Context ctx, String onde) {
        return PendingIntent.getActivity(ctx, 0, new Intent(Intent.ACTION_VIEW, Uri.parse(ctx.getString(R.string.endereco) + onde)).setClass(ctx, Site.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), FIXO);
    }
    private static PendingIntent janela(Context ctx, Class<?> c) { return PendingIntent.getActivity(ctx, 0, new Intent(ctx, c).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), FIXO); }
    private static PendingIntent aviso(Context ctx, String acao) { return PendingIntent.getBroadcast(ctx, 0, new Intent(ctx, WidgetMercado.class).setAction(acao), FIXO); }
}
