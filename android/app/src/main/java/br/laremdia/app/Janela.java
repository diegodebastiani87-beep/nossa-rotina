package br.laremdia.app;

import android.app.Activity;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Base das janelas que o widget abre por cima da tela inicial (o widget em si não aceita digitar nem arrastar). */
abstract class Janela extends Activity {
    static final int CHEIO = ViewGroup.LayoutParams.MATCH_PARENT, JUSTO = ViewGroup.LayoutParams.WRAP_CONTENT;
    LinearLayout raiz;

    @Override
    protected void onCreate(Bundle b) {
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        super.onCreate(b);
        if (!Casa.ligado(this)) { finish(); return; }
        raiz = new LinearLayout(this);
        raiz.setOrientation(LinearLayout.VERTICAL);
        raiz.setPadding(dp(18), dp(14), dp(18), dp(14));
        setContentView(raiz, new ViewGroup.LayoutParams(CHEIO, JUSTO));
        getWindow().setLayout(CHEIO, JUSTO);
        setFinishOnTouchOutside(true);
    }
    /** Mudou a lista: redesenha o widget já e envia por trás. */
    void mudou() { WidgetMercado.pintar(this); Sincronizar.ja(this, null); }

    int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }
    @SuppressWarnings("deprecation") int cor(int id) { return getResources().getColor(id); }
    /** Agrupador: o mesmo padrão do app (.ag-dia-t em visual.css). Tudo que separa grupos numa lista usa este. */
    TextView agrupador(String nome, boolean hoje) {
        TextView t = texto(nome.substring(0, 1).toUpperCase(new java.util.Locale("pt", "BR")) + nome.substring(1), 14, hoje ? R.color.w_roxo : R.color.w_texto, true);
        t.setGravity(android.view.Gravity.CENTER_VERTICAL); t.setMinHeight(dp(36)); t.setPadding(dp(12), dp(6), dp(12), dp(6)); t.setBackground(fundo(R.color.w_claro, 11));
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, JUSTO); p.setMargins(0, dp(10), 0, dp(4)); t.setLayoutParams(p);
        return t;
    }
    TextView texto(String s, float tam, int cor, boolean forte) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextSize(tam); t.setTextColor(cor(cor)); if (forte) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }
    TextView botao(String s, int corTexto, int corFundo, View.OnClickListener ao) {
        TextView t = texto(s, 15, corTexto, true);
        t.setGravity(Gravity.CENTER); t.setMinHeight(dp(48)); t.setPadding(dp(12), 0, dp(12), 0); t.setClickable(true); t.setFocusable(true);
        if (corFundo != 0) t.setBackground(fundo(corFundo, 14));
        t.setOnClickListener(ao);
        return t;
    }
    GradientDrawable fundo(int cor, float raio) { GradientDrawable g = new GradientDrawable(); g.setColor(cor(cor)); g.setCornerRadius(dp(raio)); return g; }
    void cabecalho(String titulo, String acao) {
        LinearLayout c = new LinearLayout(this); c.setGravity(Gravity.CENTER_VERTICAL);
        c.addView(texto(titulo, 18, R.color.w_texto, true), new LinearLayout.LayoutParams(0, JUSTO, 1));
        c.addView(botao(acao, R.color.w_roxo, 0, v -> finish()));
        raiz.addView(c);
    }
}
