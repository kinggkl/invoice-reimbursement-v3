import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, BarChart3, CircleDollarSign, FileText, ShieldAlert } from 'lucide-react';
import { useAuth, ROLE_SUBJECT } from '@lark-apaas/client-toolkit/auth';
import { APP_ROLES, INVOICE_CATEGORY_LABELS } from '@shared/api.interface';
import type {
  AnomalyItem,
  CategoryStat,
  DashboardStatsResponse,
  MonthlyTrendPoint,
} from '@shared/api.interface';
import { dashboard } from '@/api';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Spinner } from '@/components/ui/spinner';

interface MetricCardProps {
  label: string;
  value: string;
  icon: React.ReactNode;
  className?: string;
}

const MetricCard: React.FC<MetricCardProps> = ({ label, value, icon, className }) => (
  <Card className={className}>
    <CardContent className="flex items-center justify-between p-5">
      <div>
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
      </div>
      <div className="rounded-lg bg-primary/10 p-3 text-primary">{icon}</div>
    </CardContent>
  </Card>
);

interface CategoryBreakdownProps {
  items: CategoryStat[];
}

const CategoryBreakdown: React.FC<CategoryBreakdownProps> = ({ items }) => {
  const maxAmount: number = Math.max(...items.map((item: CategoryStat) => item.amount), 1);
  if (items.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">暂无类别数据</p>;
  }
  return (
    <div className="space-y-5">
      {items.map((item: CategoryStat) => (
        <div key={item.category}>
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-medium">{INVOICE_CATEGORY_LABELS[item.category]}</span>
            <span className="text-muted-foreground">
              ¥{item.amount.toLocaleString('zh-CN', { minimumFractionDigits: 2 })} · {item.count} 张
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${Math.min((item.amount / maxAmount) * 100, 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
};

interface TrendProps {
  items: MonthlyTrendPoint[];
}

const Trend: React.FC<TrendProps> = ({ items }) => {
  const maxAmount: number = Math.max(...items.map((item: MonthlyTrendPoint) => item.amount), 1);
  if (items.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">暂无趋势数据</p>;
  }
  return (
    <div className="flex h-56 items-end gap-3 pt-6">
      {items.map((item: MonthlyTrendPoint) => (
        <div key={item.month} className="flex min-w-0 flex-1 flex-col items-center gap-2">
          <span className="max-w-full truncate text-xs text-muted-foreground">
            ¥{item.amount.toLocaleString('zh-CN')}
          </span>
          <div className="flex h-36 w-full items-end justify-center">
            <div
              className="w-full max-w-12 rounded-t-md bg-primary/80 transition-all"
              style={{ height: `${Math.max((item.amount / maxAmount) * 100, 3)}%` }}
              title={`${item.month}: ¥${item.amount.toLocaleString('zh-CN')}`}
            />
          </div>
          <span className="text-xs text-muted-foreground">{item.month}</span>
        </div>
      ))}
    </div>
  );
};

interface AnomalyPanelProps {
  items: AnomalyItem[];
}

const AnomalyPanel: React.FC<AnomalyPanelProps> = ({ items }) => {
  const severityLabel: Record<AnomalyItem['severity'], string> = {
    error: '严重',
    warn: '警告',
    info: '提示',
  };
  if (items.length === 0) {
    return (
      <Empty className="py-8">
        <EmptyHeader>
          <EmptyMedia variant="icon"><ShieldAlert /></EmptyMedia>
          <EmptyTitle>暂无异常预警</EmptyTitle>
          <EmptyDescription>当前报销数据状态良好</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <div className="space-y-3">
      {items.map((item: AnomalyItem) => (
        <div key={item.code} className="flex items-start gap-3 rounded-lg border p-3">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-medium">{item.title}</p>
              <Badge
                variant={item.severity === 'error' ? 'destructive' : 'secondary'}
                className={
                  item.severity === 'warn'
                    ? 'bg-warning/15 text-warning-foreground'
                    : item.severity === 'info'
                      ? 'bg-muted text-muted-foreground'
                      : undefined
                }
              >
                {severityLabel[item.severity]}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{item.detail}</p>
          </div>
          {item.reimbursementId !== null && (
            <Button asChild variant="ghost" size="sm" className="shrink-0">
              <Link to={`/reimbursements/${item.reimbursementId}`}>查看</Link>
            </Button>
          )}
        </div>
      ))}
    </div>
  );
};

const DashboardPage: React.FC = () => {
  const { ability } = useAuth();
  const [stats, setStats] = useState<DashboardStatsResponse | null>(null);
  const [anomalies, setAnomalies] = useState<AnomalyItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const canSeeFinance: boolean =
    ability.can(APP_ROLES.finance, ROLE_SUBJECT) || ability.can(APP_ROLES.admin, ROLE_SUBJECT);

  useEffect(() => {
    const loadDashboard = async (): Promise<void> => {
      setLoading(true);
      setError(null);
      try {
        const [statsResponse, anomalyResponse]: [DashboardStatsResponse, { items: AnomalyItem[] }] =
          await Promise.all([dashboard.getDashboardStats(), dashboard.getDashboardAnomalies()]);
        setStats(statsResponse);
        setAnomalies(anomalyResponse.items);
      } catch (loadError: unknown) {
        setError(loadError instanceof Error ? loadError.message : '看板数据加载失败');
      } finally {
        setLoading(false);
      }
    };
    void loadDashboard();
  }, []);

  const metricItems: MetricCardProps[] = useMemo(() => {
    if (stats === null) return [];
    return [
      { label: '本月通过金额', value: `¥${stats.totalAmountThisMonth.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}`, icon: <CircleDollarSign className="size-5" /> },
      { label: '待我审批', value: String(stats.toApproveCount), icon: <ShieldAlert className="size-5" /> },
      { label: '我的发票数', value: String(stats.invoiceCount), icon: <FileText className="size-5" /> },
      { label: '待审批单数', value: String(stats.pendingCount), icon: <BarChart3 className="size-5" /> },
    ];
  }, [stats]);

  if (loading) {
    return <div className="flex min-h-[60vh] items-center justify-center"><Spinner className="size-8 text-primary" /></div>;
  }
  if (error !== null || stats === null) {
    return <div className="mx-auto max-w-3xl p-6"><Alert variant="destructive"><AlertTriangle className="size-4" /><AlertTitle>看板加载失败</AlertTitle><AlertDescription>{error ?? '暂无看板数据，请稍后重试'}</AlertDescription></Alert></div>;
  }

  return (
    <main className="min-h-screen bg-muted/30 p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div><h1 className="text-3xl font-semibold tracking-tight">工作台</h1><p className="mt-1 text-muted-foreground">查看报销业务的实时概览与异常提醒</p></div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {metricItems.map((item: MetricCardProps) => <MetricCard key={item.label} {...item} />)}
          {canSeeFinance && <MetricCard label="财务待审核 / 待付款" value={`${stats.financePendingReviewCount ?? 0} / ${stats.financePendingPaymentCount ?? 0}`} icon={<CircleDollarSign className="size-5" />} className="sm:col-span-2 xl:col-span-1" />}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card><CardHeader><CardTitle className="text-lg">类别分布</CardTitle></CardHeader><CardContent><CategoryBreakdown items={stats.categoryBreakdown} /></CardContent></Card>
          <Card><CardHeader><CardTitle className="text-lg">近 6 月趋势</CardTitle></CardHeader><CardContent><Trend items={stats.monthlyTrend} /></CardContent></Card>
        </div>
        <Card><CardHeader><CardTitle className="text-lg">异常预警</CardTitle></CardHeader><CardContent><AnomalyPanel items={anomalies} /></CardContent></Card>
      </div>
    </main>
  );
};

export default DashboardPage;
