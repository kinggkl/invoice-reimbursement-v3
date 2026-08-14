import React, { useCallback, useEffect, useState } from 'react';
import { FileText, ChevronLeft, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import type { Reimbursement, ReimbursementStatus } from '@shared/api.interface';
import {
  REIMBURSEMENT_STATUSES,
  REIMBURSEMENT_STATUS_LABELS,
  RISK_LEVEL_LABELS,
} from '@shared/api.interface';
import { reimbursements } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Spinner } from '@/components/ui/spinner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const PAGE_SIZE: number = 10;

function statusBadge(status: ReimbursementStatus): React.ReactNode {
  const variant: 'default' | 'secondary' | 'destructive' | 'outline' =
    status === 'rejected' || status === 'finance_returned'
      ? 'destructive'
      : status === 'paid'
        ? 'default'
        : 'secondary';
  return <Badge variant={variant}>{REIMBURSEMENT_STATUS_LABELS[status]}</Badge>;
}

const ReimbursementsPage: React.FC = () => {
  const navigate = useNavigate();
  const [scope, setScope] = useState<'mine' | 'toApprove'>('mine');
  const [statuses, setStatuses] = useState<ReimbursementStatus[]>([]);
  const [items, setItems] = useState<Reimbursement[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const response = await reimbursements.listReimbursements({
        scope,
        statuses: statuses.length > 0 ? statuses : undefined,
        page,
        pageSize: PAGE_SIZE,
      });
      setItems(response.items);
      setTotal(response.total);
    } catch (loadError: unknown) {
      const message: string =
        loadError instanceof Error ? loadError.message : '报销单加载失败';
      setError(message);
      if (message.includes('无操作权限')) toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [page, scope, statuses]);

  useEffect(() => {
    void load();
  }, [load]);
  const toggleStatus = (
    status: ReimbursementStatus,
    checked: boolean,
  ): void => {
    setStatuses((current: ReimbursementStatus[]) =>
      checked
        ? [...current, status]
        : current.filter((item: ReimbursementStatus) => item !== status),
    );
    setPage(1);
  };
  const totalPages: number = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <main className="min-h-screen bg-muted/30 p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">我的报销单</h1>
          <p className="mt-1 text-muted-foreground">查看报销进度与审批任务</p>
        </div>
        <Card>
          <CardHeader className="gap-4">
            <div className="flex flex-wrap gap-2">
              <Button
                variant={scope === 'mine' ? 'default' : 'outline'}
                onClick={() => {
                  setScope('mine');
                  setPage(1);
                }}
              >
                我的单据
              </Button>
              <Button
                variant={scope === 'toApprove' ? 'default' : 'outline'}
                onClick={() => {
                  setScope('toApprove');
                  setPage(1);
                }}
              >
                待我审批
              </Button>
            </div>
            <CardTitle className="text-base">状态筛选</CardTitle>
            <div className="flex flex-wrap gap-3">
              {REIMBURSEMENT_STATUSES.map((status: ReimbursementStatus) => (
                <label
                  key={status}
                  className="flex cursor-pointer items-center gap-2 text-sm"
                >
                  <Checkbox
                    checked={statuses.includes(status)}
                    onCheckedChange={(value: boolean | 'indeterminate') =>
                      toggleStatus(status, value === true)
                    }
                  />
                  {REIMBURSEMENT_STATUS_LABELS[status]}
                </label>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            {error !== null && (
              <p className="mb-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                {error}
              </p>
            )}
            {loading ? (
              <div className="flex justify-center py-12">
                <Spinner className="size-7" />
              </div>
            ) : items.length === 0 ? (
              <Empty className="py-12">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <FileText />
                  </EmptyMedia>
                  <EmptyTitle>暂无报销单</EmptyTitle>
                  <EmptyDescription>
                    当前筛选条件下没有报销记录
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>标题</TableHead>
                    <TableHead>金额</TableHead>
                    <TableHead>状态</TableHead>
                    <TableHead>提交时间</TableHead>
                    <TableHead>预审风险</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item: Reimbursement) => (
                    <TableRow
                      key={item.id}
                      className="cursor-pointer"
                      onClick={() => navigate(`/reimbursements/${item.id}`)}
                    >
                      <TableCell className="font-medium">
                        {item.title}
                      </TableCell>
                      <TableCell>¥{item.totalAmount.toFixed(2)}</TableCell>
                      <TableCell>{statusBadge(item.status)}</TableCell>
                      <TableCell>
                        {item.submittedAt?.slice(0, 16).replace('T', ' ') ??
                          '—'}
                      </TableCell>
                      <TableCell>
                        {item.precheckRiskLevel ? (
                          <Badge
                            variant={
                              item.precheckRiskLevel === 'high'
                                ? 'destructive'
                                : 'outline'
                            }
                          >
                            {RISK_LEVEL_LABELS[item.precheckRiskLevel]}风险
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <div className="mt-5 flex items-center justify-between border-t pt-4">
              <span className="text-sm text-muted-foreground">
                共 {total} 条 · 第 {page} / {totalPages} 页
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((current: number) => current - 1)}
                >
                  <ChevronLeft className="size-4" />
                  上一页
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((current: number) => current + 1)}
                >
                  下一页
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
};

export default ReimbursementsPage;
