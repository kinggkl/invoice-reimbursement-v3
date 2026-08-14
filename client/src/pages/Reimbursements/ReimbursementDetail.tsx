import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CircleAlert,
  ExternalLink,
  RotateCcw,
  Wallet,
  X,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { CanRole } from '@lark-apaas/client-toolkit/auth';
import { useCurrentUserProfile } from '@lark-apaas/client-toolkit/hooks/useCurrentUserProfile';
import { toast } from 'sonner';
import type {
  ReimbursementDetail,
  ReimbursementStatus,
} from '@shared/api.interface';
import {
  APP_ROLES,
  APPROVAL_STEP_STATUS_LABELS,
  INVOICE_CATEGORY_LABELS,
  PAYMENT_ACTION_LABELS,
  PRECHECK_CONCLUSION_LABELS,
  REIMBURSEMENT_STATUS_LABELS,
  RISK_LEVEL_LABELS,
} from '@shared/api.interface';
import { reimbursements, finance } from '@/api';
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
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';

const STATUS_FLOW: ReimbursementStatus[] = [
  'pending',
  'approved',
  'processing',
  'paid',
  'rejected',
  'finance_returned',
  'withdrawn',
];
const TERMINAL: ReimbursementStatus[] = [
  'paid',
  'rejected',
  'finance_returned',
  'withdrawn',
];

function statusBadge(status: ReimbursementStatus): React.ReactNode {
  const variant: 'default' | 'secondary' | 'destructive' = TERMINAL.includes(
    status,
  )
    ? status === 'paid'
      ? 'default'
      : 'destructive'
    : 'secondary';
  return <Badge variant={variant}>{REIMBURSEMENT_STATUS_LABELS[status]}</Badge>;
}
function severityClass(severity: string): string {
  return severity === 'error'
    ? 'border-destructive/30 bg-destructive/10 text-destructive'
    : severity === 'warn'
      ? 'border-amber-300 bg-amber-50 text-amber-800'
      : 'border-blue-200 bg-blue-50 text-blue-800';
}

const ReimbursementDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const profile = useCurrentUserProfile();
  const [detail, setDetail] = useState<ReimbursementDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [action, setAction] = useState<
    'approve' | 'reject' | 'withdraw' | 'review' | 'return' | 'paid' | null
  >(null);
  const [comment, setComment] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<string>('银行转账');
  const [paymentRef, setPaymentRef] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const load = async (): Promise<void> => {
    if (id === undefined) return;
    setLoading(true);
    try {
      setDetail(await reimbursements.getReimbursement(id));
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : '报销单加载失败');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, [id]);
  const currentStep = detail?.approvalSteps.find(
    (step) =>
      step.stepOrder === detail.currentStepOrder && step.status === 'pending',
  );
  const isCurrentApprover: boolean =
    currentStep?.approverId === profile?.user_id;
  const canWithdraw: boolean =
    detail?.status === 'pending' &&
    detail.submitterId === profile?.user_id &&
    detail.approvalSteps[0]?.status === 'pending';
  const execute = async (): Promise<void> => {
    if (id === undefined || action === null) return;
    setSubmitting(true);
    try {
      if (action === 'approve')
        await reimbursements.approveReimbursement(id, {
          comment: comment.trim() || undefined,
        });
      if (action === 'reject')
        await reimbursements.rejectReimbursement(id, {
          comment: comment.trim() || undefined,
        });
      if (action === 'withdraw') await reimbursements.withdrawReimbursement(id);
      if (action === 'review')
        await finance.financeReviewPass(id, {
          comment: comment.trim() || undefined,
        });
      if (action === 'return')
        await finance.returnFinanceReimbursement(id, {
          comment: comment.trim(),
        });
      if (action === 'paid')
        await finance.markReimbursementPaid(id, {
          paymentMethod: paymentMethod.trim(),
          paymentRef: paymentRef.trim() || undefined,
        });
      toast.success('操作成功');
      setAction(null);
      setComment('');
      setPaymentRef('');
      await load();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : '操作失败');
    } finally {
      setSubmitting(false);
    }
  };
  if (loading)
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Spinner className="size-7" />
      </div>
    );
  if (detail === null)
    return (
      <div className="p-8 text-center text-muted-foreground">
        未找到该报销单
      </div>
    );
  const currentIndex: number = STATUS_FLOW.indexOf(detail.status);
  return (
    <main className="min-h-screen bg-muted/30 p-4 md:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <Button variant="ghost" onClick={() => navigate(-1)}>
          <ArrowLeft className="size-4" />
          返回列表
        </Button>
        <Card>
          <CardContent className="flex flex-col gap-4 pt-6 md:flex-row md:items-start">
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-semibold">{detail.title}</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                提交人：{detail.submitterId} ·{' '}
                {detail.departmentName ?? '未填写部门'}
              </p>
            </div>
            <div className="text-right">
              <div className="mb-2">{statusBadge(detail.status)}</div>
              <p className="text-2xl font-semibold">
                ¥{detail.totalAmount.toFixed(2)}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>报销进度</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-7">
              {STATUS_FLOW.map((status: ReimbursementStatus, index: number) => {
                const active: boolean = index === currentIndex;
                const passed: boolean =
                  currentIndex > index && !TERMINAL.includes(detail.status);
                return (
                  <div
                    key={status}
                    className={`rounded-lg border p-3 text-center text-sm ${active ? 'border-primary bg-primary/10 text-primary' : passed ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : TERMINAL.includes(status) ? 'border-destructive/20 text-destructive/70' : 'text-muted-foreground'}`}
                  >
                    <div className="mx-auto mb-2 flex size-7 items-center justify-center rounded-full border">
                      {passed ? <Check className="size-4" /> : index + 1}
                    </div>
                    {REIMBURSEMENT_STATUS_LABELS[status]}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>发票明细（{detail.invoices.length}）</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {detail.invoices.map((invoice) => (
                <div key={invoice.id} className="rounded-lg border p-4">
                  <div className="flex justify-between gap-3">
                    <span className="font-medium">{invoice.invoiceNumber}</span>
                    <span className="font-semibold">
                      ¥{invoice.amount.toFixed(2)}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {INVOICE_CATEGORY_LABELS[invoice.category]} ·{' '}
                    {invoice.invoiceDate?.slice(0, 10) ?? '未填写日期'} ·{' '}
                    {invoice.sellerName ?? '未知销方'}
                  </p>
                  <a
                    className="mt-2 inline-flex items-center gap-1 text-sm text-primary hover:underline"
                    href={invoice.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    查看原件
                    <ExternalLink className="size-3" />
                  </a>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>审批链</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {detail.approvalSteps.map((step) => (
                  <div
                    key={step.id}
                    className="relative border-l-2 border-border pl-5"
                  >
                    <div className="absolute -left-2 top-0 size-3 rounded-full bg-primary" />
                    <div className="flex justify-between gap-3">
                      <span className="font-medium">
                        第 {step.stepOrder} 步 · {step.approverId}
                      </span>
                      <Badge
                        variant={
                          step.status === 'rejected' ? 'destructive' : 'outline'
                        }
                      >
                        {APPROVAL_STEP_STATUS_LABELS[step.status]}
                      </Badge>
                    </div>
                    {step.comment && (
                      <p className="mt-1 text-sm text-muted-foreground">
                        意见：{step.comment}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-muted-foreground">
                      {step.actedAt?.slice(0, 16).replace('T', ' ') ??
                        '等待处理'}
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>合规预审</CardTitle>
          </CardHeader>
          <CardContent>
            {detail.precheck === null ? (
              <p className="text-sm text-muted-foreground">暂无预审结果</p>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge>
                    {PRECHECK_CONCLUSION_LABELS[detail.precheck.conclusion]}
                  </Badge>
                  <Badge variant="outline">
                    {RISK_LEVEL_LABELS[detail.precheck.riskLevel]}风险
                  </Badge>
                </div>
                <p className="text-sm leading-6">
                  {detail.precheck.overallAnalysis}
                </p>
                {detail.precheck.hitRules.length > 0 && (
                  <div>
                    <h3 className="mb-2 font-medium">命中规则</h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b">
                            <th className="p-2">规则</th>
                            <th className="p-2">级别</th>
                            <th className="p-2">匹配原因</th>
                          </tr>
                        </thead>
                        <tbody>
                          {detail.precheck.hitRules.map((rule) => (
                            <tr key={rule.ruleId} className="border-b">
                              <td className="p-2">{rule.ruleName}</td>
                              <td className="p-2">{rule.severity}</td>
                              <td className="p-2">{rule.matchReason}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                {detail.precheck.risks.length > 0 && (
                  <div>
                    <h3 className="mb-2 font-medium">风险项</h3>
                    <div className="space-y-2">
                      {detail.precheck.risks.map((risk) => (
                        <div
                          key={risk.code}
                          className={`rounded-lg border p-3 text-sm ${severityClass(risk.severity)}`}
                        >
                          <p className="font-medium">{risk.title}</p>
                          <p className="mt-1">{risk.evidence}</p>
                          <p className="mt-1 opacity-80">
                            建议：{risk.suggestion}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>财务流水</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {detail.paymentRecords.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  暂无财务处理记录
                </p>
              ) : (
                detail.paymentRecords.map((record) => (
                  <div
                    key={record.id}
                    className="flex gap-3 rounded-lg border p-3 text-sm"
                  >
                    <Wallet className="mt-0.5 size-4 text-primary" />
                    <div className="flex-1">
                      <p className="font-medium">
                        {PAYMENT_ACTION_LABELS[record.action]} ·{' '}
                        {record.operatorId}
                      </p>
                      {record.comment && (
                        <p className="text-muted-foreground">
                          {record.comment}
                        </p>
                      )}
                      {record.paymentRef && (
                        <p className="text-muted-foreground">
                          流水号：{record.paymentRef}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {record.actedAt.slice(0, 16).replace('T', ' ')}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
        <div className="flex flex-wrap gap-2">
          {isCurrentApprover && detail.status === 'pending' && (
            <>
              <Button onClick={() => setAction('approve')}>
                <Check className="size-4" />
                通过
              </Button>
              <Button variant="destructive" onClick={() => setAction('reject')}>
                <X className="size-4" />
                驳回
              </Button>
            </>
          )}
          {canWithdraw && (
            <Button variant="outline" onClick={() => setAction('withdraw')}>
              <RotateCcw className="size-4" />
              撤回
            </Button>
          )}
          <CanRole roles={[APP_ROLES.finance, APP_ROLES.admin]}>
            <>
              {detail.status === 'approved' && (
                <Button onClick={() => setAction('review')}>复核通过</Button>
              )}
              {detail.status === 'approved' && (
                <Button
                  variant="destructive"
                  onClick={() => setAction('return')}
                >
                  财务退回
                </Button>
              )}
              {detail.status === 'processing' && (
                <Button onClick={() => setAction('paid')}>确认打款</Button>
              )}
            </>
          </CanRole>
        </div>
        <Dialog
          open={action !== null}
          onOpenChange={(open: boolean) => {
            if (!open) setAction(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {action === 'approve'
                  ? '通过审批'
                  : action === 'reject'
                    ? '驳回报销单'
                    : action === 'withdraw'
                      ? '撤回报销单'
                      : action === 'review'
                        ? '复核通过'
                        : action === 'return'
                          ? '财务退回'
                          : '确认打款'}
              </DialogTitle>
              <DialogDescription>
                请确认本次操作，提交后状态将立即更新。
              </DialogDescription>
            </DialogHeader>
            {action === 'paid' ? (
              <div className="space-y-3">
                <Input
                  value={paymentMethod}
                  onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                    setPaymentMethod(event.target.value)
                  }
                  placeholder="打款方式"
                />
                <Input
                  value={paymentRef}
                  onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                    setPaymentRef(event.target.value)
                  }
                  placeholder="支付流水号（可选）"
                />
              </div>
            ) : (
              action !== 'withdraw' && (
                <Textarea
                  value={comment}
                  onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) =>
                    setComment(event.target.value)
                  }
                  placeholder={
                    action === 'return'
                      ? '退回原因（必填）'
                      : '处理意见（可选）'
                  }
                />
              )
            )}
            {action === 'return' && comment.trim() === '' && (
              <p className="text-sm text-destructive">
                <CircleAlert className="mr-1 inline size-4" />
                财务退回必须填写原因
              </p>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setAction(null)}>
                取消
              </Button>
              <Button
                variant={
                  action === 'reject' || action === 'return'
                    ? 'destructive'
                    : 'default'
                }
                disabled={
                  submitting || (action === 'return' && comment.trim() === '')
                }
                onClick={() => void execute()}
              >
                {submitting && <Spinner className="mr-2" />}确认操作
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </main>
  );
};
export default ReimbursementDetailPage;
