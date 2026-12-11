import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh md:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-charcoal md:block">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(176,141,87,0.35),transparent_60%)]" />
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <p className="font-serif text-xl tracking-wide">Hotel Menu Cloud</p>
          <div>
            <p className="font-serif text-4xl leading-tight">One portal for every property&rsquo;s menu, breakfast and QR codes.</p>
            <p className="mt-4 text-white/60">Owner, property admins and reception staff sign in here.</p>
          </div>
          <p className="text-xs text-white/40">Guests don&rsquo;t need an account. They scan the hotel&rsquo;s QR code.</p>
        </div>
      </div>
      <div className="flex items-center justify-center p-6">
        <Suspense><LoginForm /></Suspense>
      </div>
    </main>
  );
}
