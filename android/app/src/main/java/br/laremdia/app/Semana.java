package br.laremdia.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.Locale;

/** "Ver mais" do widget: compromissos e tarefas de hoje e dos próximos 6 dias. */
public class Semana extends Janela {
    private LinearLayout l;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (raiz == null) return;
        cabecalho("Próximos 7 dias", "Fechar");
        ScrollView r = new ScrollView(this) {
            @Override protected void onMeasure(int w, int h) { super.onMeasure(w, View.MeasureSpec.makeMeasureSpec(getResources().getDisplayMetrics().heightPixels * 65 / 100, View.MeasureSpec.AT_MOST)); }
        };
        l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL);
        r.addView(l); raiz.addView(r);
        montar();
        Sincronizar.ja(this, () -> runOnUiThread(() -> { if (!isFinishing()) montar(); }));
    }

    private void montar() {
        l.removeAllViews();
        String antes = "";
        for (Casa.NoDia d : Casa.semana(this)) {
            if (!d.data.equals(antes)) { TextView t = texto(rotulo(d.data), 13, R.color.w_roxo, true); t.setPadding(dp(8), dp(12), 0, dp(2)); l.addView(t); antes = d.data; }
            boolean perto = d.perto();
            LinearLayout x = new LinearLayout(this); x.setGravity(Gravity.CENTER_VERTICAL); x.setMinimumHeight(dp(44)); x.setPadding(dp(8), 0, dp(8), 0);
            if (perto) x.setBackground(fundo(R.color.w_alerta, 10));
            x.addView(texto(d.hora.isEmpty() ? "dia todo" : d.hora, 14, perto ? R.color.w_ambar : R.color.w_roxo, true), new LinearLayout.LayoutParams(dp(66), JUSTO));
            x.addView(texto(d.titulo, 15, R.color.w_texto, true), new LinearLayout.LayoutParams(0, JUSTO, 1));
            TextView q = texto(perto ? "em breve · " + d.quem : d.quem, 12, perto ? R.color.w_ambar : R.color.w_fraco, perto); q.setPadding(dp(8), 0, 0, 0); x.addView(q);
            x.setOnClickListener(v -> { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(getString(R.string.endereco) + "#agenda")).setClass(this, Site.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); finish(); });
            l.addView(x);
        }
        if (l.getChildCount() == 0) l.addView(texto("Nada marcado para os próximos 7 dias.", 15, R.color.w_fraco, false));
    }
    private static String rotulo(String iso) {
        if (iso.equals(Casa.dia(0))) return "Hoje";
        if (iso.equals(Casa.dia(1))) return "Amanhã";
        try { return new SimpleDateFormat("EEEE, d 'de' MMMM", new Locale("pt", "BR")).format(new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).parse(iso)); } catch (ParseException e) { return iso; }
    }
}
