import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getConfiguredKtopNodeSecrets } from "@/lib/admin-env";
import { NodeDetailPageClient } from "@/components/nodes/NodeDetailPageClient";

export function generateStaticParams() {
  return getConfiguredKtopNodeSecrets().map((node) => ({
    id: String(node.nodeId),
  }));
}

async function ResolvedNodePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const nodeId = Number(id);
  const configured = getConfiguredKtopNodeSecrets();

  if (
    !Number.isInteger(nodeId) ||
    nodeId < 1 ||
    !configured.some((n) => n.nodeId === nodeId)
  ) {
    notFound();
  }

  return <NodeDetailPageClient nodeId={nodeId} />;
}

export default function NodeSubpage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="min-h-[calc(100vh-68px)] bg-[#f7f9fc] px-7 py-6">
          <div className="dashboard-shell mx-auto space-y-5">
            <div className="h-10 w-72 animate-pulse rounded-xl bg-slate-200" />
            <div className="h-[340px] animate-pulse rounded-3xl bg-slate-200" />
          </div>
        </main>
      }
    >
      <ResolvedNodePage params={params} />
    </Suspense>
  );
}
