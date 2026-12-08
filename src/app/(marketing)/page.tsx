import Link from "next/link";
import {
  BellIcon,
  CalendarClockIcon,
  CreditCardIcon,
  DatabaseIcon,
  GaugeIcon,
  HardDriveIcon,
  LayersIcon,
  MailIcon,
  RadioIcon,
  ScrollTextIcon,
  ShieldCheckIcon,
  TerminalIcon,
  UsersIcon,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { PricingTable } from "@/components/marketing/pricing-table";
import { site } from "@/config/site";
import { cn } from "@/lib/utils";

const features = [
  { icon: ShieldCheckIcon, title: "Auth", body: "Email/password, OAuth, email verification, password reset and impersonation, powered by Better Auth." },
  { icon: UsersIcon, title: "Teams & RBAC", body: "Organizations, invitations, owner/admin/member roles and typed permission checks." },
  { icon: CreditCardIcon, title: "Billing", body: "Stripe subscriptions per team, a customer portal and webhooks behind a swappable provider interface." },
  { icon: LayersIcon, title: "Queues & jobs", body: "defineJob() + dispatch(). Run jobs inline in dev, on BullMQ/Redis or QStash in prod, with retries and failed jobs." },
  { icon: CalendarClockIcon, title: "Scheduler", body: "schedule.job(x).daily(). Run it in the worker or with Vercel Cron, with no overlapping runs." },
  { icon: MailIcon, title: "Mail", body: "React Email templates sent via SMTP, Resend or the log driver. Mailpit catches all mail in dev." },
  { icon: BellIcon, title: "Notifications", body: "One notification, many channels: email plus an in-app bell, queued if you want." },
  { icon: HardDriveIcon, title: "File storage", body: "storage.put() to local disk or any S3-compatible service, with public and signed URLs." },
  { icon: RadioIcon, title: "Events", body: "Typed events and listeners. Run listeners inline or in the queue." },
  { icon: GaugeIcon, title: "Cache & rate limit", body: "cache.remember() and rateLimit() on memory or Redis." },
  { icon: ScrollTextIcon, title: "Audit log", body: "audit.log() for every important action. Browse it in the admin panel." },
  { icon: TerminalIcon, title: "keel CLI", body: "pnpm keel make:job, make:notification, queue:retry, schedule:list, db:seed and more." },
];

const faqs = [
  { q: "Do I need Redis?", a: "No. Everything runs on sync and memory drivers by default. Switch to Redis or QStash with one environment variable when you need it." },
  { q: "Can I deploy to Vercel?", a: "Yes. Use the qstash queue driver, Vercel Cron for the scheduler and S3/R2 for storage. Docker and VPS deployments work too." },
  { q: "Is it hard to customize?", a: "Everything is plain TypeScript in your repo. The framework code lives in src/kit; your code lives in src/jobs, src/events and the other folders next to it, the same way Laravel separates the framework from app/." },
];

export default function HomePage() {
  return (
    <>
      <section className="mx-auto max-w-6xl px-4 py-24 text-center">
        <div className="text-muted-foreground mx-auto mb-6 w-fit rounded-full border px-3 py-1 text-xs">
          Next.js 16 · Drizzle · Better Auth · Stripe
        </div>
        <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight text-balance md:text-6xl">
          Ship your SaaS this weekend, with batteries included
        </h1>
        <p className="text-muted-foreground mx-auto mt-6 max-w-2xl text-lg text-balance">{site.description}</p>
        <div className="mt-10 flex justify-center gap-3">
          <Link href="/sign-up" className={buttonVariants({ size: "lg" })}>
            Start building
          </Link>
          <Link href="/docs" className={buttonVariants({ size: "lg", variant: "outline" })}>
            Read the docs
          </Link>
        </div>
        <pre className="bg-muted mx-auto mt-14 max-w-xl overflow-x-auto rounded-xl border p-5 text-left text-sm">
          <code>{`// Laravel-style ergonomics, fully typed
await sendInvoice.dispatch({ invoiceId }, { delay: "10m" })
await notify(user, invoicePaid, { amount: 49 })
const key = await storage.putFile("avatars", file)
const stats = await cache.remember("stats", 60, loadStats)`}</code>
        </pre>
      </section>

      <section id="features" className="border-t py-24">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-center text-3xl font-bold tracking-tight">Everything a real product needs</h2>
          <p className="text-muted-foreground mx-auto mt-3 max-w-xl text-center">
            Skip the weeks of plumbing. Each battery works out of the box, and each one can be swapped out.
          </p>
          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="bg-card rounded-xl border p-6">
                <f.icon className="text-primary size-5" />
                <h3 className="mt-4 font-semibold">{f.title}</h3>
                <p className="text-muted-foreground mt-2 text-sm">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t py-24">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="mb-12 text-center text-3xl font-bold tracking-tight">Simple pricing</h2>
          <PricingTable />
        </div>
      </section>

      <section className="border-t py-24">
        <div className="mx-auto max-w-3xl px-4">
          <h2 className="mb-10 text-center text-3xl font-bold tracking-tight">FAQ</h2>
          <div className="divide-y rounded-xl border">
            {faqs.map((f) => (
              <details key={f.q} className="group p-5">
                <summary className="cursor-pointer list-none font-medium">{f.q}</summary>
                <p className="text-muted-foreground mt-3 text-sm">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t py-24 text-center">
        <DatabaseIcon className="text-primary mx-auto size-8" />
        <h2 className="mt-4 text-3xl font-bold tracking-tight">Stop rebuilding the boring parts</h2>
        <Link href="/sign-up" className={cn(buttonVariants({ size: "lg" }), "mt-8")}>
          Get started for free
        </Link>
      </section>
    </>
  );
}
