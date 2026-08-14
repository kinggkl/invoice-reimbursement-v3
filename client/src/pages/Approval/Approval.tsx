import React, { useCallback, useEffect, useState } from 'react';
import { Check, X, ClipboardCheck } from 'lucide-react';
import { toast } from 'sonner';
import type { Reimbursement } from '@shared/api.interface';
import { PRECHECK_CONCLUSION_LABELS } from '@shared/api.interface';
import { reimbursements } from '@/api';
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
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';

const ApprovalPage: React.FC = () => {
  const [items, setItems] = useState<Reimbursement[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [active, setActive] = useState<Reimbursement | null>(null);
  const [action, setAction] = useState<'approve' | 'reject' | null>(null);
  const [comment, setComment] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const response = await reimbursements.listReimbursements({
        scope: 'toApprove',
        page: 1,
        pageSize: 50,
      });
      setItems(response.items);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : '审批队列加载失败');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const submit = async (): Promise<void> => {
    if (active === null || action === null) return;
    setSubmitting(true);
    try {
      if (action === 'approve')
        await reimbursements.approveReimbursement(active.id, {
          comment: comment.trim() || undefined,
        });
      else
        await reimbursements.rejectReimbursement(active.id, {
          comment: comment.trim() || undefined,
        });
      toast.success(action === 'approve' ? '已通过审批' : '已驳回报销单');
      setActive(null);
      setAction(null);
      setComment('');
      await load();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : '操作失败');
    } finally {
      setSubmitting(false);
    }
  };
  return (
    <main className="min-h-screen bg-muted/30 p-4 md:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">审批工作台</h1>
          <p className="mt-1 text-muted-foreground">
            处理分配给您的报销审批任务
          </p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>待我审批（{items.length}）</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-12">
                <Spinner className="size-7" />
              </div>
            ) : items.length === 0 ? (
              <Empty className="py-12">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ClipboardCheck />
                  </EmptyMedia>
                  <EmptyTitle>暂无待审批</EmptyTitle>
                  <EmptyDescription>
                    当前没有需要处理的审批任务
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="space-y-3">
                {items.map((item: Reimbursement) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-4 rounded-xl border bg-card p-4 md:flex-row md:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{item.title}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        提交人：{item.submitterId} ·{' '}
                        {item.departmentName ?? '未填写部门'}
                      </p>
                    </div>
                    <span className="font-semibold">
                      ¥{item.totalAmount.toFixed(2)}
                    </span>
                    {item.precheckConclusion && (
                      <Badge variant="outline">
                        {PRECHECK_CONCLUSION_LABELS[item.precheckConclusion]}
                      </Badge>
                    )}
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() => {
                          setActive(item);
                          setAction('approve');
                        }}
                      >
                        <Check className="size-4" />
                        通过
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => {
                          setActive(item);
                          setAction('reject');
                        }}
                      >
                        <X className="size-4" />
                        驳回
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        <Dialog
          open={active !== null}
          onOpenChange={(open: boolean) => {
            if (!open) {
              setActive(null);
              setAction(null);
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {action === 'approve' ? '通过审批' : '驳回报销单'}
              </DialogTitle>
              <DialogDescription>
                可填写审批意见，提交后将更新审批链。
              </DialogDescription>
            </DialogHeader>
            <Textarea
              value={comment}
              onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) =>
                setComment(event.target.value)
              }
              placeholder="审批意见（可选）"
            />
            <DialogFooter>
              <Button variant="outline" onClick={() => setActive(null)}>
                取消
              </Button>
              <Button
                variant={action === 'reject' ? 'destructive' : 'default'}
                disabled={submitting}
                onClick={() => void submit()}
              >
                {submitting && <Spinner className="mr-2" />}确认
                {action === 'approve' ? '通过' : '驳回'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </main>
  );
};
export default ApprovalPage;
