import React from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';

export function AdminPage({ title, description, action, children }: { title: string; description: string; action?: React.ReactNode; children: React.ReactNode }): React.ReactElement {
  return <main className="min-h-screen bg-muted/30 p-4 md:p-8"><div className="mx-auto max-w-7xl space-y-6"><div className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-3xl font-semibold tracking-tight">{title}</h1><p className="mt-1 text-muted-foreground">{description}</p></div>{action}</div>{children}</div></main>;
}

export function AdminCard({ title, children, className = '' }: { title: string; children: React.ReactNode; className?: string }): React.ReactElement {
  return <Card className={className}><CardHeader><CardTitle className="text-lg">{title}</CardTitle></CardHeader><CardContent>{children}</CardContent></Card>;
}

export function FormField({ label, children }: { label: string; children: React.ReactNode }): React.ReactElement {
  return <div className="space-y-2"><Label>{label}</Label>{children}</div>;
}

export function LoadingState(): React.ReactElement {
  return <div className="flex justify-center py-12"><Spinner className="size-6 text-primary" /></div>;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }): React.ReactElement {
  return <Alert variant="destructive"><AlertTitle>加载失败</AlertTitle><AlertDescription className="flex items-center justify-between gap-3">{message}<Button variant="outline" size="sm" onClick={onRetry}>重试</Button></AlertDescription></Alert>;
}

export function EmptyState({ text }: { text: string }): React.ReactElement {
  return <Empty className="py-10"><EmptyHeader><EmptyMedia variant="icon"><span className="text-lg">—</span></EmptyMedia><EmptyTitle>{text}</EmptyTitle><EmptyDescription>点击右上角按钮创建第一条记录</EmptyDescription></EmptyHeader></Empty>;
}

export function NumberInput({ value, onChange, placeholder }: { value: number | null; onChange: (value: number | null) => void; placeholder?: string }): React.ReactElement {
  return <Input type="number" value={value === null ? '' : String(value)} placeholder={placeholder} onChange={(event: React.ChangeEvent<HTMLInputElement>) => { const text: string = event.target.value; onChange(text === '' ? null : Number(text)); }} />;
}
