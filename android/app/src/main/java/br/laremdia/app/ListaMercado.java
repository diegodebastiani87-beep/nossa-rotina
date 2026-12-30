package br.laremdia.app;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Paint;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import java.util.ArrayList;
import java.util.List;

/** Linhas da lista dentro do widget: os itens e, no fim, "Adicionar item". Com o carrinho aberto: um título e os itens já pegos. */
public class ListaMercado extends RemoteViewsService {
    @Override
    public RemoteViewsFactory onGetViewFactory(Intent i) { return new Linhas(getApplicationContext(), i.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 0)); }

    private static final class Linhas implements RemoteViewsFactory {
        private final Context ctx; private final int widget;
        private List<Casa.Item> l = new ArrayList<>();
        private boolean carrinho, algum;
        private int vazias;
        private String eu = "";
        Linhas(Context ctx, int widget) { this.ctx = ctx; this.widget = widget; }

        @Override public void onCreate() { }
        @Override public void onDestroy() { }
        @Override public void onDataSetChanged() {
            carrinho = WidgetMercado.vendoCarrinho(ctx); l = Casa.itens(ctx, carrinho); algum = !Casa.itens(ctx, true).isEmpty(); eu = Casa.eu(ctx);
            vazias = carrinho ? 0 : WidgetMercado.sobra(ctx, widget, l.size());
        }
        @Override public int getCount() { return l.size() + 1 + vazias; }
        @Override public RemoteViews getLoadingView() { return null; }
        @Override public int getViewTypeCount() { return 4; }
        @Override public long getItemId(int p) { int k = carrinho ? p - 1 : p; return k >= 0 && k < l.size() ? l.get(k).id.hashCode() : Long.MIN_VALUE + p; }
        @Override public boolean hasStableIds() { return true; }
        @Override public RemoteViews getViewAt(int p) {
            if (carrinho && p == 0) { RemoteViews t = novo(R.layout.widget_titulo); t.setTextViewText(R.id.nome, "No carrinho (" + l.size() + ")"); return t; }
            int k = carrinho ? p - 1 : p;
            if (k == l.size() && !carrinho) {
                RemoteViews a = novo(R.layout.widget_adicionar);
                a.setTextViewText(R.id.nome, !l.isEmpty() ? "Adicionar item" : algum ? "Tudo no carrinho. Toque para incluir" : "Nada para comprar. Toque para incluir");
                return abrir(a, Organizar.NOVO);
            }
            if (k >= l.size()) return abrir(novo(R.layout.widget_vazio), Organizar.NOVO);
            RemoteViews v = novo(R.layout.widget_item);
            Casa.Item i = l.get(k);
            v.setTextViewText(R.id.nome, i.n);
            v.setInt(R.id.nome, "setPaintFlags", Paint.ANTI_ALIAS_FLAG | (i.ok ? Paint.STRIKE_THRU_TEXT_FLAG : 0));
            v.setTextViewText(R.id.obs, i.obs); v.setViewVisibility(R.id.obs, i.obs.isEmpty() ? View.GONE : View.VISIBLE);
            String q = Produtos.quantidade(i.q, i.un), m = i.mexeu();
            v.setTextViewText(R.id.qtd, q); v.setViewVisibility(R.id.qtd, q.isEmpty() ? View.GONE : View.VISIBLE);
            boolean outro = !m.isEmpty() && !m.equals(eu);
            v.setViewVisibility(R.id.mexeu, outro ? View.VISIBLE : View.GONE);
            if (outro) {
                v.setTextViewText(R.id.mexeu, m.substring(0, 1)); v.setInt(R.id.mexeu, "setBackgroundResource", "Eliane".equals(m) ? R.drawable.w_pes_e : R.drawable.w_pes_d);
                v.setContentDescription(R.id.mexeu, m + (i.ed.isEmpty() ? " adicionou" : " editou"));
            }
            v.setImageViewResource(R.id.marca, i.ok ? R.drawable.marca_on : R.drawable.marca_off);
            v.setContentDescription(R.id.marca, (i.ok ? "Desmarcar " : "Marcar ") + i.n);
            v.setOnClickFillInIntent(R.id.marca, new Intent().putExtra(Toque.MARCAR, i.id));
            return abrir(v, i.id);
        }
        private RemoteViews novo(int layout) { return new RemoteViews(ctx.getPackageName(), layout); }
        private RemoteViews abrir(RemoteViews v, String foco) { v.setOnClickFillInIntent(R.id.linha, new Intent().putExtra(Toque.ABRIR, foco)); return v; }
    }
}
