package br.laremdia.app;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;

/**
 * Toque no ícone (invisível). Com o app já aberto, só o traz de volta, sem recarregar; se o banco avisou compra nova
 * desde a última vez, entrega a lista. Com o app fechado, abre do começo.
 */
public class Abrir extends Activity {
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        try { abrir(); } catch (RuntimeException e) { startActivity(doZero()); }
        finish();
        overridePendingTransition(0, 0);
    }

    private void abrir() {
        ActivityManager.AppTask aberto = appAberto();
        if (aberto == null) { startActivity(doZero()); return; }
        String fila = getSharedPreferences(LeitorNotificacoes.PREFS, MODE_PRIVATE).getString(LeitorNotificacoes.FILA, "");
        if (!Fila.temNova(fila, System.currentTimeMillis())) { aberto.moveToFront(); return; }
        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(Site.inicio(this))).setClass(this, Site.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    private Intent doZero() {
        return new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setClass(this, Site.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | (Build.VERSION.SDK_INT >= 23 ? Intent.FLAG_ACTIVITY_CLEAR_TASK : 0));
    }

    /** A janela do app, se ainda estiver viva (numActivities = 0: só sobrou na lista de recentes). */
    private ActivityManager.AppTask appAberto() {
        ActivityManager am = (ActivityManager) getSystemService(ACTIVITY_SERVICE);
        if (am == null || Build.VERSION.SDK_INT < 23) return null;
        for (ActivityManager.AppTask t : am.getAppTasks()) {
            ActivityManager.RecentTaskInfo i = t.getTaskInfo();
            ComponentName c = i.baseIntent != null ? i.baseIntent.getComponent() : null;
            if (i.numActivities > 0 && c != null && Site.class.getName().equals(c.getClassName())) return t;
        }
        return null;
    }
}
