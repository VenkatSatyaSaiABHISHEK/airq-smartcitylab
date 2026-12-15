import { getConfiguredKtopNodes } from "../lib/admin-env";

async function main() {
  const configured = getConfiguredKtopNodes();
  console.log(`Configured KTOP nodes in ENV: ${configured.length}`);
  for (const node of configured) {
    console.log(`- ${node.rawNodeNumber} (ID #${node.nodeId ?? "unassigned"})`);
  }
}

main();
