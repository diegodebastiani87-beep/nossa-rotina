package br.laremdia.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Botão "Novo" do widget: escolhe gasto, compromisso ou tarefa. O app abre no formulário e, ao salvar, volta para a tela do celular. */
public class Novo extends Janela {
    static final String GASTO = "#lancar?fechar=1", COMPROMISSO = "#agenda?novo=compromisso", TAREFA = "#agenda?novo=tarefa";

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (raiz == null) return;
        cabecalho("O que incluir?", "Cancelar");
        LinearLayout l = new LinearLayout(this);
        opcao(l, "Gasto", R.drawable.novo_gasto, GASTO);
        opcao(l, "Compromisso", R.drawable.novo_compromisso, COMPROMISSO);
        opcao(l, "Tarefa", R.drawable.novo_tarefa, TAREFA);
        raiz.addView(l);
    }
    private void opcao(LinearLayout l, String nome, int icone, String onde) {
        LinearLayout o = new LinearLayout(this);
        o.setOrientation(LinearLayout.VERTICAL); o.setGravity(Gravity.CENTER); o.setMinimumHeight(dp(84)); o.setBackground(fundo(R.color.w_campo, 16)); o.setContentDescription(nome);
        ImageView i = new ImageView(this); i.setImageResource(icone); o.addView(i, new LinearLayout.LayoutParams(dp(26), dp(26)));
        TextView t = texto(nome, 13, R.color.w_texto, true); t.setPadding(0, dp(8), 0, 0); t.setMaxLines(1); o.addView(t);
        o.setClickable(true); o.setFocusable(true);
        o.setOnClickListener(v -> { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(getString(R.string.endereco) + onde)).setClass(this, Site.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); finish(); });
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, JUSTO, 1); p.setMargins(dp(4), 0, dp(4), dp(6)); l.addView(o, p);
    }
}
