// Farm plans for token-radar-01. Written in this session.
// Every plan is generated from the protocol's own record (category, chains,
// TVL, age) — never from a hand-written list of names. Six steps, each
// 20-600 characters once trimmed, with cost and time in every step.
// Capital tiers follow TVL so a small protocol does not demand a large
// position; hold days follow age so younger protocols get a longer window.
// No step promises an airdrop or a launch date: the snapshot carries neither.

import type { SnapshotProtocol } from "./model.ts";

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : "its main chain";
}

export function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? "").toLowerCase();
  const name = p.name;
  if (c.includes("lend") || c.includes("cdp") || c.includes("collateral")) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes("dex") || c.includes("yield") || c.includes("leveraged farm")) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes("bridge")) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes("staking") || c.includes("restak")) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes("perpetual") || c.includes("derivative")) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes("prediction")) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes("curator") || c.includes("allocator")) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes("stable")) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes("rwa")) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes("insurance")) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const gas = capital >= 150 ? 8 : 4;
  return [
    { text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`, cost: "under $3 of gas for the first transaction", time: "5 minutes" },
    { text: action, cost: `$${capital} of capital and about $${gas} of gas`, time: "15 minutes to set up" },
    { text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`, cost: "about $2 of gas a week", time: "10 minutes a week" },
    { text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`, cost: `the $${capital} stays in the position`, time: `${hold} days` },
    { text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`, cost: "no fee to check, and never pay to claim", time: "10 minutes" },
    { text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`, cost: "nothing but the log", time: "5 minutes" },
  ];
}

/** Total out-of-pocket farm cost (capital excluded — it stays in position). */
export function farmCostUsd(p: SnapshotProtocol): number {
  const capital = capitalFor(p);
  return 3 + (capital >= 150 ? 8 : 4) + 8; // setup gas + ~4 weeks of weekly gas
}
