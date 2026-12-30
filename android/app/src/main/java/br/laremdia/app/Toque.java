package br.laremdia.app;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/** Toque numa linha do widget. A lista do Android só aceita um destino para todos os toques, então esta tela invisível decide: marcar o item ou abrir a lista. */
public class Toque extends Activity {
    static final String MARCAR = "marcar", ABRIR = "abrir";

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        String marcar = getIntent().getStringExtra(MARCAR), abrir = getIntent().getStringExtra(ABRIR);
        if (marcar != null) {
            Casa.Item i = Casa.item(this, marcar);
            if (i != null) { Casa.marcar(this, i.id, !i.ok); WidgetMercado.pintar(this); Sincronizar.ja(getApplicationContext(), null); }
        } else if (abrir != null) startActivity(new Intent(this, Organizar.class).putExtra(Organizar.FOCO, abrir).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        finish();
        overridePendingTransition(0, 0);
    }
}
