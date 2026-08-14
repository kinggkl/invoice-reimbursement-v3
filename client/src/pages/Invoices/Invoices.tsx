import React, { useCallback, useEffect, useState } from 'react';
import { useDropzone, type Accept, type FileRejection } from 'react-dropzone';
import {
  ChevronLeft,
  ChevronRight,
  FileImage,
  FileText,
  Search,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  CreateInvoiceDto,
  Invoice,
  InvoiceCategory,
  InvoiceFileType,
  InvoiceOcrResult,
} from '@shared/api.interface';
import {
  INVOICE_CATEGORIES,
  INVOICE_CATEGORY_LABELS,
} from '@shared/api.interface';
import { invoices } from '@/api';
import { uploadFile } from '@/components/business-ui/api/files/service';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const PAGE_SIZE: number = 10;
const ACCEPTED_FILES: Accept = { 'image/*': [], 'application/pdf': ['.pdf'] };
const CATEGORY_OPTIONS: InvoiceCategory[] = [...INVOICE_CATEGORIES];

interface InvoiceFormValue {
  invoiceNumber: string;
  invoiceCode: string;
  invoiceDate: string;
  amount: string;
  taxAmount: string;
  sellerName: string;
  buyerName: string;
  category: InvoiceCategory;
}

interface InvoiceFormProps {
  value: InvoiceFormValue;
  onChange: (value: InvoiceFormValue) => void;
  onSubmit: () => void;
  submitting: boolean;
}

function emptyForm(): InvoiceFormValue {
  return {
    invoiceNumber: '', invoiceCode: '', invoiceDate: '', amount: '', taxAmount: '',
    sellerName: '', buyerName: '', category: 'other',
  };
}

function formFromOcr(result: InvoiceOcrResult): InvoiceFormValue {
  return {
    invoiceNumber: result.invoiceNumber,
    invoiceCode: result.invoiceCode,
    invoiceDate: result.invoiceDate,
    amount: String(result.amount),
    taxAmount: String(result.taxAmount),
    sellerName: result.sellerName,
    buyerName: result.buyerName,
    category: result.category,
  };
}

const InvoiceForm: React.FC<InvoiceFormProps> = ({ value, onChange, onSubmit, submitting }) => {
  const update = (key: keyof InvoiceFormValue, nextValue: string): void => {
    onChange({ ...value, [key]: nextValue });
  };
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2"><Label>发票号码 *</Label><Input value={value.invoiceNumber} onChange={(event: React.ChangeEvent<HTMLInputElement>) => update('invoiceNumber', event.target.value)} /></div>
      <div className="space-y-2"><Label>发票代码</Label><Input value={value.invoiceCode} onChange={(event: React.ChangeEvent<HTMLInputElement>) => update('invoiceCode', event.target.value)} /></div>
      <div className="space-y-2"><Label>开票日期</Label><Input type="date" value={value.invoiceDate.slice(0, 10)} onChange={(event: React.ChangeEvent<HTMLInputElement>) => update('invoiceDate', event.target.value)} /></div>
      <div className="space-y-2"><Label>金额 *</Label><Input type="number" min="0" step="0.01" value={value.amount} onChange={(event: React.ChangeEvent<HTMLInputElement>) => update('amount', event.target.value)} /></div>
      <div className="space-y-2"><Label>税额</Label><Input type="number" min="0" step="0.01" value={value.taxAmount} onChange={(event: React.ChangeEvent<HTMLInputElement>) => update('taxAmount', event.target.value)} /></div>
      <div className="space-y-2"><Label>销方名称</Label><Input value={value.sellerName} onChange={(event: React.ChangeEvent<HTMLInputElement>) => update('sellerName', event.target.value)} /></div>
      <div className="space-y-2"><Label>购方名称</Label><Input value={value.buyerName} onChange={(event: React.ChangeEvent<HTMLInputElement>) => update('buyerName', event.target.value)} /></div>
      <div className="space-y-2"><Label>类别</Label><Select value={value.category} onValueChange={(next: string) => update('category', next)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{CATEGORY_OPTIONS.map((category: InvoiceCategory) => <SelectItem key={category} value={category}>{INVOICE_CATEGORY_LABELS[category]}</SelectItem>)}</SelectContent></Select></div>
      <DialogFooter className="sm:col-span-2"><Button type="button" onClick={onSubmit} disabled={submitting}>{submitting && <Spinner className="mr-2" />}登记发票</Button></DialogFooter>
    </div>
  );
};

const InvoicesPage: React.FC = () => {
  const [items, setItems] = useState<Invoice[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [usage, setUsage] = useState<string>('');
  const [category, setCategory] = useState<string>('');
  const [keyword, setKeyword] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState<boolean>(false);
  const [dialogOpen, setDialogOpen] = useState<boolean>(false);
  const [dialogTitle, setDialogTitle] = useState<string>('识别结果确认');
  const [fileUrl, setFileUrl] = useState<string>('');
  const [fileType, setFileType] = useState<InvoiceFileType>('image');
  const [form, setForm] = useState<InvoiceFormValue>(emptyForm());
  const [submitting, setSubmitting] = useState<boolean>(false);

  const loadInvoices = useCallback(async (): Promise<void> => {
    setLoading(true); setError(null);
    try {
      const response = await invoices.listInvoices({
        usage: usage === '' ? undefined : usage as 'unused' | 'used',
        category: category === '' ? undefined : category as InvoiceCategory,
        keyword: keyword.trim() === '' ? undefined : keyword.trim(),
        page, pageSize: PAGE_SIZE,
      });
      setItems(response.items); setTotal(response.total);
    } catch (loadError: unknown) {
      setError(loadError instanceof Error ? loadError.message : '发票列表加载失败');
    } finally { setLoading(false); }
  }, [category, keyword, page, usage]);

  useEffect(() => { void loadInvoices(); }, [loadInvoices]);

  const recognize = async (file: File): Promise<void> => {
    setUploading(true);
    try {
      const uploaded = await uploadFile(file);
      const nextFileType: InvoiceFileType = file.type === 'application/pdf' ? 'pdf' : 'image';
      setFileUrl(uploaded.url); setFileType(nextFileType);
      const result: InvoiceOcrResult = await invoices.recognizeInvoice({ fileUrl: uploaded.url, fileType: nextFileType });
      setForm(formFromOcr(result)); setDialogTitle('识别结果确认'); setDialogOpen(true);
    } catch (recognizeError: unknown) {
      const message: string = recognizeError instanceof Error ? recognizeError.message : '识别失败，请手动录入';
      toast.error(message);
      setForm(emptyForm()); setDialogTitle('手动录入发票'); setDialogOpen(true);
    } finally { setUploading(false); }
  };

  const onDrop = useCallback((acceptedFiles: File[], rejectedFiles: FileRejection[]): void => {
    if (rejectedFiles.length > 0) { toast.error('仅支持图片或 PDF 文件'); return; }
    const firstFile: File | undefined = acceptedFiles[0];
    if (firstFile !== undefined) void recognize(firstFile);
  }, []);
  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop, accept: ACCEPTED_FILES, multiple: false });

  const openManual = (): void => { setFileUrl(''); setFileType('image'); setForm(emptyForm()); setDialogTitle('手动录入发票'); setDialogOpen(true); };
  const submit = async (): Promise<void> => {
    const amount: number = Number(form.amount);
    if (form.invoiceNumber.trim() === '' || !Number.isFinite(amount) || amount < 0) { toast.error('请填写发票号码和有效金额'); return; }
    setSubmitting(true);
    const dto: CreateInvoiceDto = { invoiceNumber: form.invoiceNumber.trim(), invoiceCode: form.invoiceCode || undefined, invoiceDate: form.invoiceDate || undefined, amount, taxAmount: form.taxAmount === '' ? undefined : Number(form.taxAmount), sellerName: form.sellerName || undefined, buyerName: form.buyerName || undefined, category: form.category, fileUrl, fileType };
    try { await invoices.createInvoice(dto); toast.success('发票登记成功'); setDialogOpen(false); setPage(1); await loadInvoices(); }
    catch (submitError: unknown) { toast.error(submitError instanceof Error ? submitError.message : '登记失败'); }
    finally { setSubmitting(false); }
  };
  const totalPages: number = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return <main className="min-h-screen bg-muted/30 p-4 md:p-8"><div className="mx-auto max-w-7xl space-y-6">
    <div><h1 className="text-3xl font-semibold tracking-tight">发票管理</h1><p className="mt-1 text-muted-foreground">上传发票，智能识别并登记可报销凭证</p></div>
    <Card><CardContent className="pt-6"><div {...getRootProps()} className="cursor-pointer rounded-xl border-2 border-dashed border-primary/30 bg-primary/5 p-8 text-center transition hover:border-primary"><input {...getInputProps()} />{uploading ? <><Spinner className="mx-auto size-8" /><p className="mt-3 font-medium">正在上传并识别…</p></> : <><Upload className="mx-auto size-8 text-primary" /><p className="mt-3 font-medium">{isDragActive ? '松开以上传发票' : '拖拽图片或 PDF 到这里，或点击上传'}</p><p className="mt-1 text-sm text-muted-foreground">支持 JPG、PNG、WEBP、PDF</p></>}</div><div className="mt-4 flex justify-center"><Button variant="outline" onClick={(event: React.MouseEvent<HTMLButtonElement>) => { event.stopPropagation(); openManual(); }} disabled={uploading}>手动录入</Button></div></CardContent></Card>
    <Card><CardHeader><CardTitle>发票列表</CardTitle><div className="flex flex-col gap-3 pt-3 md:flex-row"><div className="relative flex-1"><Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input className="pl-9" placeholder="搜索发票号、销方名称" value={keyword} onChange={(event: React.ChangeEvent<HTMLInputElement>) => { setKeyword(event.target.value); setPage(1); }} /></div><Select value={usage} onValueChange={(next: string) => { setUsage(next); setPage(1); }}><SelectTrigger className="w-full md:w-32"><SelectValue placeholder="使用状态" /></SelectTrigger><SelectContent><SelectItem value="">全部状态</SelectItem><SelectItem value="unused">未使用</SelectItem><SelectItem value="used">已使用</SelectItem></SelectContent></Select><Select value={category} onValueChange={(next: string) => { setCategory(next); setPage(1); }}><SelectTrigger className="w-full md:w-32"><SelectValue placeholder="发票类别" /></SelectTrigger><SelectContent><SelectItem value="">全部类别</SelectItem>{CATEGORY_OPTIONS.map((item: InvoiceCategory) => <SelectItem key={item} value={item}>{INVOICE_CATEGORY_LABELS[item]}</SelectItem>)}</SelectContent></Select></div></CardHeader><CardContent>
      {error !== null && <Alert variant="destructive"><AlertTitle>加载失败</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
      {loading ? <div className="flex justify-center py-12"><Spinner className="size-7" /></div> : items.length === 0 ? <Empty className="py-12"><EmptyHeader><EmptyMedia variant="icon"><FileText /></EmptyMedia><EmptyTitle>暂无发票</EmptyTitle><EmptyDescription>上传或手动录入一张发票开始使用</EmptyDescription></EmptyHeader></Empty> : <Table><TableHeader><TableRow><TableHead>发票号</TableHead><TableHead>类别</TableHead><TableHead>金额</TableHead><TableHead>开票日期</TableHead><TableHead>销方</TableHead><TableHead>状态</TableHead></TableRow></TableHeader><TableBody>{items.map((item: Invoice) => <TableRow key={item.id}><TableCell className="font-medium">{item.invoiceNumber}</TableCell><TableCell><Badge variant="secondary">{INVOICE_CATEGORY_LABELS[item.category]}</Badge></TableCell><TableCell>¥{item.amount.toFixed(2)}</TableCell><TableCell>{item.invoiceDate?.slice(0, 10) ?? '—'}</TableCell><TableCell className="max-w-48 truncate">{item.sellerName ?? '—'}</TableCell><TableCell>{item.reimbursementId !== null ? <a className="text-primary hover:underline" href={`/reimbursements/${item.reimbursementId}`}>已占用 · 查看报销单</a> : <Badge variant="outline">未使用</Badge>}</TableCell></TableRow>)}</TableBody></Table>}
      <div className="mt-5 flex items-center justify-between border-t pt-4"><span className="text-sm text-muted-foreground">共 {total} 条 · 第 {page} / {totalPages} 页</span><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage((current: number) => current - 1)} disabled={page <= 1 || loading}><ChevronLeft className="size-4" />上一页</Button><Button variant="outline" size="sm" onClick={() => setPage((current: number) => current + 1)} disabled={page >= totalPages || loading}>下一页<ChevronRight className="size-4" /></Button></div></div>
    </CardContent></Card>
    <Dialog open={dialogOpen} onOpenChange={setDialogOpen}><DialogContent className="max-w-3xl"><DialogHeader><DialogTitle>{dialogTitle}</DialogTitle><DialogDescription>请核对识别结果，确认后登记发票。</DialogDescription></DialogHeader><InvoiceForm value={form} onChange={setForm} onSubmit={() => void submit()} submitting={submitting} /></DialogContent></Dialog>
  </div></main>;
};

export default InvoicesPage;
