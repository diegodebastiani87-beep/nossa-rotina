package br.laremdia.app;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.os.Build;
import android.os.Bundle;
import android.widget.Toast;

/**
 * Chamado pelo app (laremdia://widget), sozinho quando o widget está na tela ou pelo botão em Ajustes: recebe o login desta pessoa e confere no banco antes de guardar.
 * Um site qualquer também consegue chamar esta tela, mas um login sem acesso à casa é recusado e nada muda.
 */
public class LigarWidget extends Activity {
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        String token = getIntent().getStringExtra("t"), quem = getIntent().getStringExtra("q");
        if (token == null || token.length() > 4000 || !("Diego".equals(quem) || "Eliane".equals(quem))) { finish(); return; }
        boolean naTela = WidgetMercado.faltaLigar(this);
        if (naTela) finish(); // não atrapalha quem está usando o app: liga por trás
        new Thread(() -> {
            String erro = null;
            try { Casa.ligar(getApplicationContext(), token, quem); }
            catch (Casa.Recusado e) { erro = "Esta conta não tem acesso à casa."; }
            catch (Exception e) { erro = "Não foi possível ligar o widget. Confira a internet e tente de novo."; }
            String msg = erro;
            runOnUiThread(() -> { pronto(msg); if (!naTela) finish(); });
        }).start();
    }
    private void pronto(String erro) {
        if (erro != null) { Toast.makeText(getApplicationContext(), erro, Toast.LENGTH_LONG).show(); return; }
        AppWidgetManager g = AppWidgetManager.getInstance(this);
        ComponentName w = new ComponentName(this, WidgetMercado.class);
        WidgetMercado.pintar(this);
        Toast.makeText(getApplicationContext(), "Widget ligado", Toast.LENGTH_SHORT).show();
        if (g.getAppWidgetIds(w).length == 0 && Build.VERSION.SDK_INT >= 26 && g.isRequestPinAppWidgetSupported()) g.requestPinAppWidget(w, null, null); // o Android pergunta se quer pôr na tela
    }
}
