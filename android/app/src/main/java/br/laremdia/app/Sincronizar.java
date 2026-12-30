package br.laremdia.app;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

/** Conversa com o banco em segundo plano: quando a internet volta e a cada 15 minutos (o mínimo que o Android permite). */
public class Sincronizar extends JobService {
    private static final int AGORA = 71, SEMPRE = 72;

    @Override
    public boolean onStartJob(JobParameters p) {
        new Thread(() -> { boolean ok = tentar(getApplicationContext()); jobFinished(p, !ok && p.getJobId() == AGORA); }).start();
        return true;
    }
    @Override
    public boolean onStopJob(JobParameters p) { return p.getJobId() == AGORA; }

    /** Envia e lê já; se não der (sem internet), deixa marcado para quando ela voltar. depois: para avisar que acabou. */
    static void ja(Context ctx, Runnable depois) {
        Context app = ctx.getApplicationContext();
        new Thread(() -> { try { if (!tentar(app)) marcar(app, AGORA); } finally { if (depois != null) depois.run(); } }).start();
    }
    private static boolean tentar(Context ctx) {
        try { Casa.sincronizar(ctx); return true; }
        catch (Exception e) { return e instanceof Casa.Recusado && ((Casa.Recusado) e).codigo < 500; } // login recusado: insistir não resolve
        finally { WidgetMercado.pintar(ctx); }
    }
    static void deTempoEmTempo(Context ctx) { marcar(ctx, SEMPRE); }
    static void parar(Context ctx) { JobScheduler js = (JobScheduler) ctx.getSystemService(JOB_SCHEDULER_SERVICE); js.cancel(AGORA); js.cancel(SEMPRE); }
    private static void marcar(Context ctx, int id) {
        JobInfo.Builder b = new JobInfo.Builder(id, new ComponentName(ctx, Sincronizar.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY);
        if (id == SEMPRE) b.setPeriodic(15 * 60_000);
        ((JobScheduler) ctx.getSystemService(JOB_SCHEDULER_SERVICE)).schedule(b.build());
    }
}
