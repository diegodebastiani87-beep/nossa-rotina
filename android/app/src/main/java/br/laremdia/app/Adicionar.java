package br.laremdia.app;

import android.os.Bundle;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.util.List;
import java.util.Map;

/** Botão "Adicionar" do widget: digita, escolhe a sugestão e a janela fecha sozinha. */
public class Adicionar extends Janela {
    private String[] catalogo;
    private Map<String, Integer> usos;
    private LinearLayout sugestoes;
    private EditText campo;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (raiz == null) return;
        catalogo = getResources().getStringArray(R.array.catalogo); usos = Casa.usos(this);
        cabecalho("Adicionar à lista", "Cancelar");
        campo = new EditText(this);
        campo.setHint("Ex.: 2 leite"); campo.setSingleLine(true); campo.setTextSize(17);
        campo.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES); campo.setImeOptions(EditorInfo.IME_ACTION_DONE);
        campo.setTextColor(cor(R.color.w_texto)); campo.setHintTextColor(cor(R.color.w_fraco));
        campo.setBackground(fundo(R.color.w_campo, 14)); campo.setPadding(dp(14), dp(12), dp(14), dp(12));
        campo.setOnEditorActionListener((v, a, e) -> { incluir(Produtos.ler(campo.getText().toString()).n); return true; });
        campo.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int i, int c, int d) { }
            @Override public void onTextChanged(CharSequence s, int i, int a, int c) { }
            @Override public void afterTextChanged(Editable e) { sugerir(); }
        });
        raiz.addView(campo, new LinearLayout.LayoutParams(CHEIO, JUSTO));
        sugestoes = new LinearLayout(this); sugestoes.setOrientation(LinearLayout.VERTICAL); sugestoes.setPadding(0, dp(6), 0, 0);
        raiz.addView(sugestoes);
        campo.requestFocus();
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE | WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
    }

    private void sugerir() {
        sugestoes.removeAllViews();
        Produtos.Texto t = Produtos.ler(campo.getText().toString());
        if (t.n.isEmpty()) return;
        List<String> l = Produtos.sugerir(t.n, catalogo, usos, 5);
        boolean igual = false;
        for (String s : l) { igual |= Produtos.chave(s).equals(Produtos.chave(t.n)); opcao(s, s, t); }
        if (!igual) opcao("Adicionar “" + t.n + "”", t.n, t);
    }
    private void opcao(String rotulo, String nome, Produtos.Texto t) {
        Casa.Item ja = Casa.achar(this, nome);
        String q = Produtos.quantidade(t.q, t.un);
        TextView v = botao(rotulo + (q.isEmpty() ? "" : " · " + q) + (ja != null && !ja.ok ? "  (já na lista)" : ""), ja != null && !ja.ok ? R.color.w_fraco : R.color.w_texto, 0, x -> incluir(nome));
        v.setGravity(Gravity.CENTER_VERTICAL); v.setPadding(dp(4), 0, dp(4), 0);
        sugestoes.addView(v, new LinearLayout.LayoutParams(CHEIO, JUSTO));
    }
    private void incluir(String nome) {
        if (nome.trim().isEmpty()) return;
        Produtos.Texto t = Produtos.ler(campo.getText().toString());
        String certo = Produtos.nome(nome, catalogo, usos);
        Casa.Item ja = Casa.achar(this, certo);
        if (ja == null) Casa.adicionar(this, certo, t.q, t.un);
        else {
            if (ja.ok) Casa.marcar(this, ja.id, false);
            if (ja.ok || t.q > 0) Casa.quantidade(this, ja.id, t.q, t.un);
        }
        mudou();
        Toast.makeText(getApplicationContext(), ja == null ? certo + " na lista" : ja.ok ? ja.n + " voltou para a lista" : ja.n + " já está na lista", Toast.LENGTH_SHORT).show();
        finish();
    }
}
