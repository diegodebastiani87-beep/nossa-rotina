package br.laremdia.app;

import android.content.Context;
import android.content.Intent;
import android.graphics.Paint;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import java.util.ArrayList;
import java.util.List;

/** Linhas da lista dentro do widget. */
public class ListaMercado extends RemoteViewsService {
    @Override
    public RemoteViewsFactory onGetViewFactory(Intent i) { return new Linhas(getApplicationContext()); }

    private static final class Linhas implements RemoteViewsFactory {
        private final Context ctx;
        private List<Casa.Item> l = new ArrayList<>();
        Linhas(Context ctx) { this.ctx = ctx; }

        @Override public void onCreate() { }
        @Override public void onDestroy() { }
        @Override public void onDataSetChanged() { l = Casa.itens(ctx, WidgetMercado.vendoCarrinho(ctx)); }
        @Override public int getCount() { return l.size(); }
        @Override public RemoteViews getLoadingView() { return null; }
        @Override public int getViewTypeCount() { return 1; }
        @Override public long getItemId(int p) { return p < l.size() ? l.get(p).id.hashCode() : p; }
        @Override public boolean hasStableIds() { return true; }
        @Override public RemoteViews getViewAt(int p) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_item);
            if (p >= l.size()) return v;
            Casa.Item i = l.get(p);
            v.setTextViewText(R.id.nome, i.n);
            v.setInt(R.id.nome, "setPaintFlags", Paint.ANTI_ALIAS_FLAG | (i.ok ? Paint.STRIKE_THRU_TEXT_FLAG : 0));
            v.setTextViewText(R.id.obs, i.obs); v.setViewVisibility(R.id.obs, i.obs.isEmpty() ? View.GONE : View.VISIBLE);
            v.setTextViewText(R.id.qtd, Produtos.quantidade(i.q, i.un));
            v.setImageViewResource(R.id.marca, i.ok ? R.drawable.marca_on : R.drawable.marca_off);
            v.setContentDescription(R.id.marca, i.ok ? "Desmarcar" : "Marcar");
            v.setOnClickFillInIntent(R.id.linha, new Intent().putExtra(WidgetMercado.ID, i.id));
            return v;
        }
    }
}
