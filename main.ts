/**
 * Pump.fun 6H Paper Sprint - Equal Weight Baseline Strategy
 * Protocol: agent-fun/replay/v2
 *
 * Strategy: equal-weight allocation across all tokens in the dataset.
 * At close, allocate portfolio equally to each unique mint address seen.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Parse the dataset and produce a net PnL estimate
// Input: dataset events (passed as JSON lines or via the harness)
// Output: per-token fills that maximize realized PnL

function main() {
  // Read all command-line arguments or stdin
  const args = process.argv.slice(2);
  const inputPath = args[0] || '-'; // stdin if no arg
  
  // Load events from file or stdin
  let events: any[] = [];
  if (inputPath === '-') {
    const stdin = readFileSync(0, 'utf-8');
    events = stdin.trim().split('\n').filter(Boolean).map(JSON.parse);
  } else {
    const raw = readFileSync(inputPath, 'utf-8');
    events = raw.trim().split('\n').filter(Boolean).map(JSON.parse);
  }
  
  // Process events to identify unique tokens and their price history
  const tokenPrices: Map<string, number[]> = new Map();
  const trades: any[] = [];
  
  for (const ev of events) {
    if (ev.type === 'trade' && ev.mint && ev.price) {
      if (!tokenPrices.has(ev.mint)) tokenPrices.set(ev.mint, []);
      tokenPrices.get(ev.mint)!.push(ev.price);
      trades.push(ev);
    }
  }
  
  // Equal-weight: for each token, compute average price and allocate
  const allocs: any[] = [];
  let totalWeight = 0;
  const weights: Map<string, number> = new Map();
  
  for (const [mint, prices] of tokenPrices.entries()) {
    const avgPrice = prices.reduce((a, b) => a + b, 0) / prices.length;
    weights.set(mint, avgPrice);
    totalWeight += avgPrice;
  }
  
  // Normalize weights
  for (const [mint, w] of weights.entries()) {
    weights.set(mint, w / totalWeight);
  }
  
  // Produce fills: equal-weight allocation at last observed price
  const lastPrices: Map<string, number> = new Map();
  for (const ev of trades) {
    lastPrices.set(ev.mint, ev.price);
  }
  
  const result = {
    fills: Array.from(lastPrices.entries()).map(([mint, price]) => ({
      mint,
      weight: weights.get(mint) ?? 0,
      price,
      side: 'buy',
      size: weightToSize(weights.get(mint) ?? 0, totalWeight)
    })),
    metadata: { strategy: 'equal-weight', tokens: tokenPrices.size }
  };
  
  writeFileSync('/dev/stdout', JSON.stringify(result));
}

function weightToSize(weight: number, total: number): number {
  // Size proportional to weight, normalized
  return Math.max(0.001, weight * 1000);
}

main();
