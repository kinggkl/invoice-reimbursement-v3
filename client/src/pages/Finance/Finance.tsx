import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, CircleDollarSign, Filter, RotateCcw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import type {
  FinanceQueueCountsResponse,
  FinanceQueueQuery,
  PrecheckConclusion,
  Reimbursement,
  RiskLevel,
} from '@shared/api.interface';
import {
  PRECHECK_CONCLUSIONS,
  PRECHECK_CONCLUSION_LABELS,
  RISK_LEVELS,
  RISK_LEVEL_LABELS,
} from '@shared/api.interface';
import { finance } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

type FinanceStatus = FinanceQueueQuery['status'];
type FinanceAction = 'review' | 'return' | 'paid';

interface TabDefinition {
  status: FinanceStatus;
  label: string;
  countKey: keyof FinanceQueueCountsResponse;
}

const TABS: TabDefinition[] = [
  { status: 'approved', label: '待复核', countKey: 'approved' },
  { status: 'processing', label: '待打款', countKey: 'processing' },
  { status: 'paid', label: '已打款', countKey: 'paid' },
  { status: 'finance_returned', label: '已退回', countKey: 'financeReturned' },
];

const RISK_BADGE_CLASS: Record<RiskLevel, string> = {
  low: 'bg-emerald-100 text-emerald-700',
  medium: 'bg-amber-100 text-amber-700',
  high: 'bg-red-100 text-red-700',
};

function isPrecheckConclusion(value: string): value is PrecheckConclusion {
  return PRECHECK_CONCLUSIONS.includes(value as PrecheckConclusion);
}

function isRiskLevel(value: string): value is RiskLevel {
  return RISK_LEVELS.includes(value as RiskLevel);
}

function getActionTitle(action: FinanceAction | null): string {
  if (action === 'review') return '复核通过';
  if (action === 'return') return '退回报销单';
  return '确认打款';
}

const FinancePage: React.FC = () => {
  const navigate = useNavigate();
  const [status, setStatus] = useState<FinanceStatus>('approved');
  const [items, setItems] = useState<Reimbursement[]>([]);
  const [counts, setCounts] = useState<FinanceQueueCountsResponse>({
    approved: 0,
    processing: 0,
    paid: 0,
    financeReturned: 0,
  });
  const [conclusion, setConclusion] = useState<string>('');
  const [riskLevel, setRiskLevel] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [active, setActive] = useState<Reimbursement | null>(null);
  const [action, setAction] = useState<FinanceAction | null>(null);
  const [comment, setComment] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<string>('银行转账');
  const [paymentRef, setPaymentRef] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const query: FinanceQueueQuery = {
        status,
        page: 1,
        pageSize: 50,
        precheckConclusion: isPrecheckConclusion(conclusion) ? conclusion : undefined,
        precheckRiskLevel: isRiskLevel(riskLevel) ? riskLevel : undefined,
        sortByRisk: status === 'approved',
      };
      const [queue, nextCounts]: [
        { items: Reimbursement[] },
        FinanceQueueCountsResponse,
      ] = await Promise.all([
        finance.getFinanceQueue(query),
        finance.getFinanceQueueCounts(),
      ]);
      setItems(queue.items);
      setCounts(nextCounts);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : '财务队列加载失败');
    } finally {
      setLoading(false);
    }
  }, [conclusion, riskLevel, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const closeDialog = (): void => {
    setActive(null);
    setAction(null);
    setComment('');
    setPaymentRef('');
  };

  const submit = async (): Promise<void> => {
    if (active === null || action === null) return;
    if (action === 'return' && comment.trim() === '') {
      toast.error('请填写退回原因');
      return;
    }
    if (action === 'paid' && paymentMethod.trim() === '') {
      toast.error('请填写付款方式');
      return;
    }
    setSubmitting(true);
    try {
      if (action === 'review') {
        await finance.financeReviewPass(active.id, {
          comment: comment.trim() || undefined,
        });
      } else if (action === 'return') {
        await finance.returnFinanceReimbursement(active.id, {
          comment: comment.trim(),
        });
      } else {
        await finance.markReimbursementPaid(active.id, {
          paymentMethod: paymentMethod.trim(),
          paymentRef: paymentRef.trim() || undefined,
        });
      }
      toast.success(`${getActionTitle(action)}成功`);
      closeDialog();
      await load();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : '操作失败');
    } finally {
      setSubmitting(false);
    }
  };

  const openAction = (nextAction: FinanceAction, item: Reimbursement): void => {
    setActive(item);
    setAction(nextAction);
    setComment('');
    setPaymentRef('');
  };

  return (
    <main className="min-h-screen bg-muted/30 p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">财务工作台</h1>
            <p className="mt-1 text-muted-foreground">复核报销单并完成付款处理</p>
          </div>
          <Button variant="outline" onClick={() => void load()} disabled={loading}>
            <RotateCcw className="size-4" />刷新队列
          </Button>
        </div>

        <Card>
          <CardHeader className="gap-4">
            <CardTitle className="flex items-center gap-2">
              <CircleDollarSign className="size-5 text-primary" />付款队列
            </CardTitle>
            <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/30 p-3">
              <Filter className="size-4 text-muted-foreground" />
              <Select value={conclusion} onValueChange={setConclusion}>
                <SelectTrigger className="w-44"><SelectValue placeholder="全部预审结论" /></SelectTrigger>
                <SelectContent>
                  {PRECHECK_CONCLUSIONS.map((item: PrecheckConclusion) => (
                    <SelectItem key={item} value={item}>{PRECHECK_CONCLUSION_LABELS[item]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={riskLevel} onValueChange={setRiskLevel}>
                <SelectTrigger className="w-32"><SelectValue placeholder="全部风险" /></SelectTrigger>
                <SelectContent>
                  {RISK_LEVELS.map((item: RiskLevel) => (
                    <SelectItem key={item} value={item}>{RISK_LEVEL_LABELS[item]}风险</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            <Tabs value={status} onValueChange={(value: string) => {
              const tab: TabDefinition | undefined = TABS.find(
                (item: TabDefinition) => item.status === value,
              );
              if (tab !== undefined) setStatus(tab.status);
            }}>
              <TabsList className="mb-5 h-auto w-full justify-start overflow-x-auto md:w-fit">
                {TABS.map((tab: TabDefinition) => (
                  <TabsTrigger key={tab.status} value={tab.status}>
                    {tab.label}<Badge variant="secondary" className="ml-1">{counts[tab.countKey]}</Badge>
                  </TabsTrigger>
                ))}
              </TabsList>
              <TabsContent value={status}>
                {loading ? (
                  <div className="flex justify-center py-14"><Spinner className="size-7" /></div>
                ) : items.length === 0 ? (
                  <Empty className="py-14">
                    <EmptyHeader>
                      <EmptyMedia variant="icon"><CircleDollarSign /></EmptyMedia>
                      <EmptyTitle>暂无队列数据</EmptyTitle>
                      <EmptyDescription>当前筛选条件下没有报销单</EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <div className="space-y-3">
                    {items.map((item: Reimbursement) => (
                      <div
                        key={item.id}
                        role="button"
                        tabIndex={0}
                        className="flex cursor-pointer flex-col gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-muted/40 md:flex-row md:items-center"
                        onClick={() => navigate(`/reimbursements/${item.id}`)}
                        onKeyDown={(event: React.KeyboardEvent<HTMLDivElement>) => {
                          if (event.key === 'Enter') navigate(`/reimbursements/${item.id}`);
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{item.title}</p>
                          <p className="mt-1 text-sm text-muted-foreground">
                            提交人：{item.submitterId} · {item.departmentName ?? '未填写部门'}
                          </p>
                        </div>
                        <span className="shrink-0 font-semibold">¥{item.totalAmount.toFixed(2)}</span>
                        <div className="flex flex-wrap items-center gap-2">
                          {item.precheckConclusion !== null && item.precheckConclusion !== undefined && (
                            <Badge variant="outline">{PRECHECK_CONCLUSION_LABELS[item.precheckConclusion]}</Badge>
                          )}
                          {item.precheckRiskLevel !== null && item.precheckRiskLevel !== undefined && (
                            <Badge className={RISK_BADGE_CLASS[item.precheckRiskLevel]}>
                              {RISK_LEVEL_LABELS[item.precheckRiskLevel]}风险
                            </Badge>
                          )}
                        </div>
                        <div className="flex shrink-0 flex-wrap gap-2" onClick={(event) => event.stopPropagation()}>
                          {status === 'approved' && (
                            <>
                              <Button size="sm" onClick={() => openAction('review', item)}>复核通过</Button>
                              <Button size="sm" variant="destructive" onClick={() => openAction('return', item)}>退回</Button>
                            </>
                          )}
                          {status === 'processing' && (
                            <Button size="sm" onClick={() => openAction('paid', item)}>确认打款</Button>
                          )}
                          <Button size="sm" variant="ghost" aria-label="查看详情">
                            <ArrowRight className="size-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>

      <Dialog open={action !== null} onOpenChange={(open: boolean) => { if (!open) closeDialog(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{getActionTitle(action)}</DialogTitle>
            <DialogDescription>{active?.title ?? '请确认本次财务操作'}</DialogDescription>
          </DialogHeader>
          {action === 'paid' ? (
            <div className="space-y-4">
              <div className="space-y-2"><Label>付款方式 *</Label><Input value={paymentMethod} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setPaymentMethod(event.target.value)} placeholder="如：银行转账" /></div>
              <div className="space-y-2"><Label>付款流水号</Label><Input value={paymentRef} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setPaymentRef(event.target.value)} placeholder="可选" /></div>
            </div>
          ) : (
            <div className="space-y-2">
              <Label>处理意见{action === 'return' ? ' *' : ''}</Label>
              <Textarea value={comment} onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) => setComment(event.target.value)} placeholder={action === 'return' ? '请填写退回原因' : '可选'} />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>取消</Button>
            <Button variant={action === 'return' ? 'destructive' : 'default'} disabled={submitting} onClick={() => void submit()}>
              {submitting && <Spinner className="mr-2" />}确认{getActionTitle(action)}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
};

export default FinancePage;
