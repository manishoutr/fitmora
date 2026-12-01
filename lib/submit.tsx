'use client';
import { useFormStatus } from 'react-dom';
export function SubmitBtn({ children, className, busy }: any) {
  const { pending } = useFormStatus();
  return <button className={className} disabled={pending} style={pending ? { opacity: .55, pointerEvents: 'none' } : {}}>{pending ? (busy || 'Working…') : children}</button>;
}
