package br.laremdia.app;

import android.app.AlertDialog;
import android.graphics.Paint;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ArrayAdapter;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/** Botão "Organizar" do widget: a mesma lista do app (marcar, arrastar pelo tracinho e abrir os detalhes na quantidade). */
public class Organizar extends Janela {
    private static final String[] UN = {"", "kg", "g", "L", "ml", "cx", "pct", "dz"}, UN_NOME = {"unidade", "kg", "g", "litro", "ml", "caixa", "pacote", "dúzia"};
    private LinearLayout falta, pegos;
    private ScrollView rolo;
    private boolean arrastando;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (raiz == null) return;
        cabecalho("Organizar a lista", "Pronto");
        rolo = new ScrollView(this) {
            @Override protected void onMeasure(int w, int h) { super.onMeasure(w, View.MeasureSpec.makeMeasureSpec(getResources().getDisplayMetrics().heightPixels * 65 / 100, View.MeasureSpec.AT_MOST)); }
        };
        LinearLayout dentro = new LinearLayout(this); dentro.setOrientation(LinearLayout.VERTICAL);
        falta = new LinearLayout(this); falta.setOrientation(LinearLayout.VERTICAL);
        pegos = new LinearLayout(this); pegos.setOrientation(LinearLayout.VERTICAL);
        dentro.addView(falta); dentro.addView(pegos); rolo.addView(dentro); raiz.addView(rolo);
        montar();
        Sincronizar.ja(this, () -> runOnUiThread(() -> { if (!isFinishing() && !arrastando) montar(); }));
    }

    private void montar() {
        falta.removeAllViews(); pegos.removeAllViews();
        for (Casa.Item i : Casa.itens(this, false)) falta.addView(linha(i));
        List<Casa.Item> p = Casa.itens(this, true);
        if (falta.getChildCount() == 0) falta.addView(texto(p.isEmpty() ? "Lista vazia." : "Tudo no carrinho.", 15, R.color.w_fraco, false));
        if (!p.isEmpty()) { TextView t = texto("No carrinho (" + p.size() + ")", 14, R.color.w_fraco, true); t.setPadding(0, dp(14), 0, dp(4)); pegos.addView(t); }
        for (Casa.Item i : p) pegos.addView(linha(i));
    }

    private View linha(Casa.Item i) {
        LinearLayout l = new LinearLayout(this); l.setGravity(Gravity.CENTER_VERTICAL); l.setMinimumHeight(dp(52)); l.setTag(i.id); l.setBackgroundColor(cor(R.color.w_fundo));
        View.OnClickListener marca = v -> { Casa.marcar(this, i.id, !i.ok); mudou(); montar(); };
        ImageView c = new ImageView(this); c.setImageResource(i.ok ? R.drawable.marca_on : R.drawable.marca_off); c.setPadding(0, dp(11), dp(12), dp(11)); c.setOnClickListener(marca);
        c.setContentDescription((i.ok ? "Desmarcar " : "Marcar ") + i.n);
        l.addView(c, new LinearLayout.LayoutParams(dp(36), dp(46)));
        LinearLayout t = new LinearLayout(this); t.setOrientation(LinearLayout.VERTICAL); t.setGravity(Gravity.CENTER_VERTICAL); t.setMinimumHeight(dp(46)); t.setOnClickListener(marca);
        TextView n = texto(i.n, 16, i.ok ? R.color.w_fraco : R.color.w_texto, true); if (i.ok) n.setPaintFlags(n.getPaintFlags() | Paint.STRIKE_THRU_TEXT_FLAG);
        t.addView(n); if (!i.obs.isEmpty()) t.addView(texto(i.obs, 13, R.color.w_fraco, false));
        l.addView(t, new LinearLayout.LayoutParams(0, JUSTO, 1));
        String q = Produtos.quantidade(i.q, i.un);
        TextView d = botao(q.isEmpty() ? "Qtd" : q, q.isEmpty() ? R.color.w_fraco : R.color.w_texto, 0, v -> detalhes(i));
        d.setTextSize(14); d.setContentDescription("Quantidade e detalhes: " + i.n); l.addView(d);
        if (!i.ok) {
            ImageView a = new ImageView(this); a.setImageResource(R.drawable.alca); a.setPadding(dp(8), dp(11), dp(4), dp(11)); a.setContentDescription("Mudar a ordem de " + i.n);
            a.setOnTouchListener(new Arrasto(l)); l.addView(a, new LinearLayout.LayoutParams(dp(36), dp(46)));
        }
        return l;
    }

    /** Arrasta a linha; as vizinhas abrem espaço e a ordem é gravada ao soltar. */
    private final class Arrasto implements View.OnTouchListener {
        private final View linha;
        private float y0, y; private int rolo0, de, para; private int[] topos;
        private final Runnable rolar = new Runnable() { @Override public void run() {
            if (!arrastando) return;
            int[] p = new int[2]; rolo.getLocationOnScreen(p);
            int v = y < p[1] + dp(48) ? -dp(5) : y > p[1] + rolo.getHeight() - dp(48) ? dp(5) : 0;
            if (v != 0) { rolo.scrollBy(0, v); mover(); }
            rolo.postDelayed(this, 16);
        } };
        Arrasto(View linha) { this.linha = linha; }

        @Override public boolean onTouch(View v, MotionEvent e) {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    if (arrastando) return false;
                    arrastando = true; rolo.requestDisallowInterceptTouchEvent(true);
                    y0 = y = e.getRawY(); rolo0 = rolo.getScrollY(); de = para = falta.indexOfChild(linha);
                    topos = new int[falta.getChildCount()]; for (int k = 0; k < topos.length; k++) topos[k] = falta.getChildAt(k).getTop();
                    linha.setElevation(dp(8)); rolo.post(rolar); return true;
                case MotionEvent.ACTION_MOVE: y = e.getRawY(); mover(); return true;
                case MotionEvent.ACTION_UP: soltar(true); return true;
                case MotionEvent.ACTION_CANCEL: soltar(false); return true;
                default: return true;
            }
        }
        private void mover() {
            int ult = topos.length - 1, h = linha.getHeight();
            float topo = Math.max(0, Math.min(topos[ult] + falta.getChildAt(ult).getHeight() - h, topos[de] + y - y0 + rolo.getScrollY() - rolo0));
            para = de;
            for (int k = 0; k <= ult; k++) {
                if (k == de) continue;
                View o = falta.getChildAt(k); float meio = topos[k] + o.getHeight() / 2f;
                boolean sobe = k > de && topo + h > meio, desce = k < de && topo < meio;
                if (sobe) para = Math.max(para, k); if (desce) para = Math.min(para, k);
                o.setTranslationY(sobe ? -h : desce ? h : 0);
            }
            linha.setTranslationY(topo - topos[de]);
        }
        private void soltar(boolean vale) {
            arrastando = false; rolo.removeCallbacks(rolar);
            List<String> ids = new ArrayList<>();
            for (int k = 0; k < falta.getChildCount(); k++) ids.add((String) falta.getChildAt(k).getTag());
            if (vale && para != de) { ids.add(para, ids.remove(de)); Casa.ordenar(Organizar.this, ids); mudou(); }
            montar();
        }
    }

    private void detalhes(Casa.Item i) {
        LinearLayout f = new LinearLayout(this); f.setOrientation(LinearLayout.VERTICAL); f.setPadding(dp(22), dp(8), dp(22), 0);
        LinearLayout qu = new LinearLayout(this);
        EditText q = new EditText(this); q.setHint("Quantidade"); q.setInputType(InputType.TYPE_CLASS_TEXT); q.setRawInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL); q.setText(i.q > 0 ? Produtos.numero(i.q) : "");
        Spinner u = new Spinner(this); u.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, UN_NOME));
        for (int k = 0; k < UN.length; k++) if (UN[k].equals(i.un)) u.setSelection(k);
        qu.addView(q, new LinearLayout.LayoutParams(0, JUSTO, 1)); qu.addView(u, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1));
        EditText o = new EditText(this); o.setHint("Observação: marca, tipo, tamanho"); o.setSingleLine(true); o.setText(i.obs);
        f.addView(qu); f.addView(o);
        new AlertDialog.Builder(this).setTitle(i.n).setView(f)
            .setPositiveButton("Salvar", (d, w) -> {
                double n = 0; try { n = Double.parseDouble(q.getText().toString().trim().replace(',', '.')); } catch (NumberFormatException e) { /* vazio: sem quantidade */ }
                String un = UN[u.getSelectedItemPosition()];
                Casa.detalhes(this, i.id, n > 0 ? n : un.isEmpty() ? 0 : 1, un, o.getText().toString().trim()); mudou(); montar();
            })
            .setNegativeButton("Cancelar", null)
            .setNeutralButton("Tirar da lista", (d, w) -> { Casa.tirar(this, i.id); mudou(); montar(); })
            .show();
    }
}
