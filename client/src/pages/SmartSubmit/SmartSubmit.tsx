import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, FileText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import type { ActiveDepartmentItem, Invoice, InvoiceCategory, PreviewChainResponse } from '@shared/api.interface';
import { invoices, reimbursements, admin } from '@/api';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { INVOICE_CATEGORIES, INVOICE_CATEGORY_LABELS } from '@shared/api.interface';

const STEPS: string[] = ['选择发票', '填写信息', '确认提交'];
interface FormState { title: string; reason: string; departmentId: string; }
const SmartSubmitPage: React.FC = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState<number>(1);
  const [invoicesList, setInvoicesList] = useState<Invoice[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [departments, setDepartments] = useState<ActiveDepartmentItem[]>([]);
  const [form, setForm] = useState<FormState>({ title: '', reason: '', departmentId: '' });
  const [chain, setChain] = useState<PreviewChainResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [chainLoading, setChainLoading] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async (): Promise<void> => {
      setLoading(true); setError(null);
      try {
        const [invoiceResponse, departmentResponse] = await Promise.all([invoices.listInvoices({ usage: 'unused', page: 1, pageSize: 50 }), admin.listActiveDepartments()]);
        setInvoicesList(invoiceResponse.items); setDepartments(departmentResponse.items);
      } catch (loadError: unknown) { setError(loadError instanceof Error ? loadError.message : '初始化数据加载失败'); }
      finally { setLoading(false); }
    };
    void load();
  }, []);

  const selectedInvoices: Invoice[] = useMemo(() => invoicesList.filter((item: Invoice) => selectedIds.includes(item.id)), [invoicesList, selectedIds]);
  const totalAmount: number = useMemo(() => selectedInvoices.reduce((sum: number, item: Invoice) => sum + item.amount, 0), [selectedInvoices]);
  const toggleInvoice = (id: string, checked: boolean): void => setSelectedIds((current: string[]) => checked ? [...current, id] : current.filter((itemId: string) => itemId !== id));
  const goNext = (): void => {
    if (step === 1 && selectedIds.length === 0) { toast.error('请至少选择一张发票'); return; }
    if (step === 2 && (form.title.trim() === '' || form.departmentId === '')) { toast.error('请填写标题并选择部门'); return; }
    setStep((current: number) => Math.min(3, current + 1));
  };
  const goPreview = async (): Promise<void> => {
    const categoryAmounts: Partial<Record<InvoiceCategory, number>> = {};
    selectedInvoices.forEach((item: Invoice) => { categoryAmounts[item.category] = (categoryAmounts[item.category] ?? 0) + item.amount; });
    setChainLoading(true);
    try { setChain(await reimbursements.previewApprovalChain({ totalAmount, categoryAmounts, departmentId: form.departmentId })); }
    catch (previewError: unknown) { toast.error(previewError instanceof Error ? previewError.message : '审批链预览失败'); }
    finally { setChainLoading(false); }
  };
  useEffect(() => { if (step === 3 && form.departmentId !== '' && selectedIds.length > 0) void goPreview(); }, [step]);
  const submit = async (): Promise<void> => {
    if (form.title.trim() === '') { toast.error('请输入报销标题'); return; }
    setSubmitting(true);
    try { const result = await reimbursements.smartSubmitReimbursement({ title: form.title.trim(), reason: form.reason.trim() || undefined, existingInvoiceIds: selectedIds, departmentId: form.departmentId, departmentName: departments.find((item: ActiveDepartmentItem) => item.departmentId === form.departmentId)?.departmentName ?? '' }); toast.success('报销单提交成功'); navigate(`/reimbursements/${result.id}`); }
    catch (submitError: unknown) { toast.error(submitError instanceof Error ? submitError.message : '提交失败'); }
    finally { setSubmitting(false); }
  };
  if (loading) return <div className="flex min-h-[60vh] items-center justify-center"><Spinner className="size-7" /></div>;
  return <main className="min-h-screen bg-muted/30 p-4 md:p-8"><div className="mx-auto max-w-5xl space-y-6"><div><h1 className="text-3xl font-semibold tracking-tight">智能报销</h1><p className="mt-1 text-muted-foreground">选择已登记发票，快速创建报销单</p></div>
    <div className="flex items-center justify-center gap-2 md:gap-8">{STEPS.map((label: string, index: number) => { const number: number = index + 1; return <React.Fragment key={label}><div className="flex items-center gap-2"><div className={`flex size-9 items-center justify-center rounded-full border-2 text-sm font-semibold ${step >= number ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/30 text-muted-foreground'}`}>{step > number ? <Check className="size-4" /> : number}</div><span className={step >= number ? 'font-medium' : 'text-muted-foreground'}>{label}</span></div>{number < 3 && <div className={`h-px w-8 md:w-20 ${step > number ? 'bg-primary' : 'bg-border'}`} />}</React.Fragment>; })}</div>
    {error !== null && <Alert variant="destructive"><AlertTitle>加载失败</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
    {step === 1 && <Card><CardHeader><CardTitle>选择未使用发票</CardTitle></CardHeader><CardContent>{invoicesList.length === 0 ? <Empty className="py-12"><EmptyHeader><EmptyMedia variant="icon"><FileText /></EmptyMedia><EmptyTitle>暂无可用发票</EmptyTitle><EmptyDescription>请先到发票管理登记发票</EmptyDescription></EmptyHeader></Empty> : <div className="space-y-2">{invoicesList.map((item: Invoice) => <label key={item.id} className="flex cursor-pointer items-center gap-3 rounded-lg border p-4 hover:bg-muted/50"><Checkbox checked={selectedIds.includes(item.id)} onCheckedChange={(checked: boolean | 'indeterminate') => toggleInvoice(item.id, checked === true)} /><div className="min-w-0 flex-1"><p className="font-medium">{item.invoiceNumber}</p><p className="text-sm text-muted-foreground">{item.sellerName ?? '未知销方'} · {item.invoiceDate?.slice(0, 10) ?? '未填写'}</p></div><Badge variant="secondary">{INVOICE_CATEGORY_LABELS[item.category]}</Badge><span className="font-semibold">¥{item.amount.toFixed(2)}</span></label>)}</div>}<div className="mt-5 flex justify-end border-t pt-4 text-lg font-semibold">已选 {selectedIds.length} 张，合计 ¥{totalAmount.toFixed(2)}</div></CardContent></Card>}
    {step === 2 && <Card><CardHeader><CardTitle>填写报销信息</CardTitle></CardHeader><CardContent className="space-y-5"><div className="space-y-2"><Label>报销标题 *</Label><Input value={form.title} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, title: event.target.value })} placeholder="例如：3 月上海出差报销" /></div><div className="space-y-2"><Label>报销事由</Label><Textarea value={form.reason} onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) => setForm({ ...form, reason: event.target.value })} placeholder="补充本次报销的业务背景" /></div><div className="space-y-2"><Label>所属部门 *</Label><Select value={form.departmentId} onValueChange={(departmentId: string) => setForm({ ...form, departmentId })}><SelectTrigger><SelectValue placeholder="请选择部门" /></SelectTrigger><SelectContent>{departments.map((item: ActiveDepartmentItem) => <SelectItem key={item.departmentId} value={item.departmentId}>{item.departmentName}</SelectItem>)}</SelectContent></Select></div></CardContent></Card>}
    {step === 3 && <Card><CardHeader><CardTitle>确认提交</CardTitle></CardHeader><CardContent className="space-y-5"><div className="rounded-lg bg-muted p-4"><div className="flex justify-between"><span>报销标题</span><span className="font-medium">{form.title}</span></div><div className="mt-2 flex justify-between"><span>发票金额</span><span className="font-semibold">¥{totalAmount.toFixed(2)}</span></div><div className="mt-2 flex justify-between"><span>部门</span><span>{departments.find((item: ActiveDepartmentItem) => item.departmentId === form.departmentId)?.departmentName ?? '—'}</span></div></div><div><h3 className="mb-3 font-medium">审批链预览</h3>{chainLoading ? <div className="flex justify-center py-6"><Spinner /></div> : chain === null ? <p className="text-sm text-muted-foreground">暂时无法获取审批链</p> : <div className="space-y-2">{chain.steps.map((item) => <div key={`${item.userId}-${item.name}`} className="flex items-center gap-3 rounded-lg border p-3"><div className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary">{item.name.slice(0, 1)}</div><span className="flex-1">{item.name}</span><Badge variant="outline">{item.source === 'dept_leader' ? '部门负责人' : '指定审批人'}</Badge></div>)}</div>}</div></CardContent></Card>}
    <div className="flex justify-between"><Button variant="outline" onClick={() => setStep((current: number) => Math.max(1, current - 1))} disabled={step === 1}><ChevronLeft className="size-4" />上一步</Button>{step < 3 ? <Button onClick={goNext}>下一步<ChevronRight className="size-4" /></Button> : <Button onClick={() => void submit()} disabled={submitting || chainLoading}>{submitting && <Spinner className="mr-2" />}确认提交</Button>}</div>
  </div></main>;
};
export default SmartSubmitPage;
