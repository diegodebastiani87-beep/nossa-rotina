package br.laremdia.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** Abre o app publicado. Aberto pelo ícone, leva a versão do aplicativo e as compras guardadas (Fila). */
public class Site extends LauncherActivity {
    @Override
    protected Uri getLaunchingUrl() {
        Uri pedido = getIntent().getData();
        return pedido != null ? pedido : Uri.parse(inicio(this));
    }

    /** Endereço do Início com ?apk=versão e as compras da fila, que passam a contar como entregues. */
    static String inicio(Context ctx) {
        String versao = "";
        try { versao = "?apk=" + ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0).versionCode; } catch (Exception semVersao) { /* abre assim mesmo */ }
        if (WidgetMercado.faltaLigar(ctx)) versao += (versao.isEmpty() ? "?" : "&") + "w=1"; // o app entrega o login ao widget sozinho
        synchronized (LeitorNotificacoes.class) {
            SharedPreferences p = ctx.getSharedPreferences(LeitorNotificacoes.PREFS, MODE_PRIVATE);
            String fila = p.getString(LeitorNotificacoes.FILA, "");
            long agora = System.currentTimeMillis();
            p.edit().putString(LeitorNotificacoes.FILA, Fila.marcarEntregues(fila, agora)).apply();
            return ctx.getString(R.string.endereco) + versao + Fila.endereco(fila, agora);
        }
    }
}
