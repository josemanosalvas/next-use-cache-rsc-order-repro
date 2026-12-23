import type { ReactNode } from "react";
import { Suspense } from "react";
import { cookies } from "next/headers";

// Each widget awaits, blocks for 1 ms and emits a long <style> string, which
// React Flight writes as its own text row.
async function AsyncWidget({ name, children }: { name: string; children?: ReactNode }) {
  for (let i = 0; i < 5; i++) await Promise.resolve();
  const until = performance.now() + 1;
  while (performance.now() < until);
  return (
    <div data-widget={name}>
      <style>{`.${name}{display:block}`.repeat(150)}</style>
      {children}
    </div>
  );
}

function Tree({ prefix, depth }: { prefix: string; depth: number }) {
  if (depth === 0) return <span>{prefix}</span>;
  return (
    <>
      {[0, 1, 2].map((i) => (
        <AsyncWidget key={i} name={`${prefix}-${i}`}>
          <Tree prefix={`${prefix}-${i}`} depth={depth - 1} />
        </AsyncWidget>
      ))}
    </>
  );
}

// Header and Footer are shared by every page. Their fills are slow enough that
// concurrent regenerations of other pages join them.
async function Header() {
  "use cache";
  await new Promise((resolve) => setTimeout(resolve, 300));
  return (
    <header>
      <Tree prefix="header" depth={3} />
    </header>
  );
}

async function Footer() {
  "use cache";
  await new Promise((resolve) => setTimeout(resolve, 300));
  return (
    <footer>
      <Tree prefix="footer" depth={3} />
    </footer>
  );
}

async function Login() {
  const jar = await cookies();
  return <span>{jar.has("session") ? "logged in" : "log in"}</span>;
}

async function Content({ id }: { id: string }) {
  "use cache";
  return <main>Page {id}</main>;
}

export function generateStaticParams() {
  return Array.from({ length: 10 }, (_, i) => ({ id: String(i) }));
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <Header />
      <Suspense fallback={<span>…</span>}>
        <Login />
      </Suspense>
      <Content id={id} />
      <Footer />
    </>
  );
}
