"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { LoaderCircle, Lock, ShoppingBag } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { STORE } from "@/lib/config";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: String(f.get("email")),
      password: String(f.get("password")),
    });
    if (error) {
      setLoading(false);
      return setError(error.message);
    }
    const next = params.get("next");
    const { data: isAdmin } = await supabase.rpc("is_admin");
    if (!isAdmin) {
      // Partner accounts only get the read-only partner portal
      const { data: me } = await supabase.rpc("partner_me");
      if (me) {
        router.replace(next && next.startsWith("/partner") ? next : "/partner");
        router.refresh();
        return;
      }
      await supabase.auth.signOut();
      setLoading(false);
      return setError("This account does not have admin access.");
    }
    router.replace(next && (next.startsWith("/admin") || next.startsWith("/partner")) ? next : "/admin");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="card w-full max-w-sm space-y-4 p-7">
      <div className="text-center">
        <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600 text-white">
          <ShoppingBag className="h-6 w-6" />
        </span>
        <h1 className="mt-3 text-xl font-extrabold">{STORE.name} Admin</h1>
        <p className="text-sm text-gray-500">Sign in to manage your store</p>
      </div>
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" required autoComplete="email" className="input" />
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <input id="password" name="password" type="password" required autoComplete="current-password" className="input" />
      </div>
      {error && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      <button disabled={loading} className="btn-primary w-full">
        {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />} Sign in
      </button>
    </form>
  );
}

export default function AdminLoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <Suspense>
        <LoginForm />
      </Suspense>
    </div>
  );
}
