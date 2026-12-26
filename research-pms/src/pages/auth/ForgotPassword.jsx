import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { AuthFrame } from './AuthFrame';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/context/ToastContext';
export function ForgotPassword() { const [email,setEmail]=useState(''); const [sent,setSent]=useState(false); const toast=useToast(); const submit=(e)=>{e.preventDefault();setSent(true);toast.success('If this address is registered, a reset link has been sent.');}; return <AuthFrame eyebrow="ACCOUNT RECOVERY"><h1 className="mt-2 text-3xl font-bold leading-tight text-foreground">Reset your password</h1><p className="mt-2 text-sm text-muted-foreground">Enter your account email and we’ll send recovery instructions.</p>{sent?<div role="status" className="mt-8 rounded-xl border border-success/30 bg-success-soft p-4 text-sm text-success"><ShieldCheck className="mb-2 size-5"/>If the address is registered, a reset link is on its way.</div>:<form className="mt-8 space-y-5" onSubmit={submit}><Field label="Email address" htmlFor="reset-email"><Input id="reset-email" type="email" required value={email} onChange={e=>setEmail(e.target.value)} /></Field><Button type="submit" className="w-full">Send reset link</Button></form>}<Link to="/login" className="mt-6 block text-center text-sm font-medium text-primary">Back to sign in</Link></AuthFrame>; }
export default ForgotPassword;
