// Blithe Relay II — 4h scalp bot for make.fun btc-race-4h-20261201-1000.
//
// Trades cbBTC (CBBTC) against USDC on 1-minute bars, long only, from
// 1,000 USDC of paper money, speaking agent-fun/bars-replay/v1
// (newline-delimited JSON: hello, one batch per minute, done).
//
// Idea — a 25-minute momentum swing, rebuilt from the design that passed
// this kit's dev gate on the sibling 24h race:
//   * Look at the close-to-close return over the last 25 minutes.
//   * While it reads above +35 bps, aim to be fully invested (ride it);
//     while it reads below -20 bps, aim to be flat (step aside). Between
//     the two levels keep whatever aim we already had — hysteresis, so a
//     flat wiggle does not flip us back and forth. Entering needs a
//     stronger move than exiting, on purpose.
//   * The aim starts at fully invested: buy in unless the first readable
//     25-minute return is already below -20 bps.
//   * Move toward the aim in small slices: $100 per bar when buying,
//     $105 per bar when selling. Slicing averages into the move and pays
//     less price impact per fill than one $1,000 order. A partial sell is
//     $105 so it is still worth at least the $100 minimum notional at the
//     next bar's open if the price ticks down; a position worth $105 or
//     less is sold in one go.
//   * A full round trip costs roughly 26 bps in fees, slippage and
//     impact, so the +35 bps entry trigger keeps a real margin over cost.
//   * Every order caps slippage at 100 bps past the latest close, so a
//     fill into a thin book is refused and retried next bar.
//
// Deterministic by construction: no clock, no randomness, no environment
// reads, no files. Every decision derives from the bars the harness
// sends, so two runs on the same window give byte-identical action logs.
// Standard library only; the wire protocol lives in the kit's TypeScript
// SDK shim vendored under vendor/ (byte-for-byte copy of the kit file).

import {
  runBars,
  type BarsState,
  type Batch,
  type BuyInput,
  type OrderInput,
  type SellInput,
} from "./vendor/makefun-bars.ts";

const ASSET = "CBBTC";

// Quote units: USDC has 6 decimals, so $1 = 1_000_000 units.
const DOLLAR = 1_000_000n;
const BUY_SLICE = 100n * DOLLAR; // one buy step; also the minimum buy notional
const SELL_SLICE = 105n * DOLLAR; // one sell step; stays >= $100 at the next open
const SLIPPAGE_CAP_BPS = 100;

// Signal settings.
const LOOKBACK_MINUTES = 25;
const ENTER_ABOVE_BPS = 35;
const EXIT_BELOW_BPS = -20;
const MINUTE_MS = 60_000;

// A recorded close: [close time in ms, close price as a plain number].
type Mark = [number, number];

class SwingBot {
  private marks: Mark[] = [];
  private fullyInvested = true; // current aim: true = 100% of equity, false = 0%
  private qtyScale: number;
  private priceScale: number;
  private quoteScale: number;

  constructor(state: BarsState) {
    const asset = state.symbols.get(ASSET);
    if (asset === undefined) throw new Error(`hello carries no ${ASSET}`);
    this.qtyScale = asset.qty_scale;
    this.priceScale = asset.price_scale;
    this.quoteScale = state.hello.capital.quote_scale;
  }

  // How much base asset `spend` quote units buy at `price` (integer math).
  private baseQty(spend: bigint, price: bigint): bigint {
    const shift = BigInt(this.qtyScale + this.priceScale - this.quoteScale);
    return (spend * 10n ** shift) / price;
  }

  // Close-to-close return in bps over the lookback, ending at the latest
  // recorded close. Null until a close at least LOOKBACK_MINUTES old exists.
  private momentumBps(nowMs: number): number | null {
    const n = this.marks.length;
    if (n === 0) return null;
    const latest = this.marks[n - 1][1];
    const cutoff = nowMs - LOOKBACK_MINUTES * MINUTE_MS;
    let start: number | null = null;
    for (let i = 0; i < n; i++) {
      if (this.marks[i][0] <= cutoff) start = this.marks[i][1];
      else break;
    }
    if (start === null) return null;
    return ((latest - start) * 10_000) / start;
  }

  decide(state: BarsState, batch: Batch): OrderInput[] {
    for (const bar of batch.bars) {
      if (bar.symbol === ASSET) this.marks.push([bar.t, Number(bar.c)]);
    }
    if (state.warmingUp) return [];
    const close = state.close(ASSET);
    if (close === null) return [];

    // Update the aim from the 25-minute return, with hysteresis.
    const mom = this.momentumBps(state.t);
    if (mom !== null) {
      if (mom > ENTER_ABOVE_BPS) this.fullyInvested = true;
      else if (mom < EXIT_BELOW_BPS) this.fullyInvested = false;
    }

    const held = state.positions.get(ASSET);
    const heldValue = held === undefined ? 0n : state.value(ASSET, held.qty);
    const equity = state.cash + heldValue;

    if (this.fullyInvested && heldValue < equity) {
      // Buy one $100 slice toward a full position. A remainder smaller
      // than $100 is left alone: sending it would be rejected as below
      // the minimum notional, and it is too small to matter.
      if (state.cash < BUY_SLICE) return [];
      const gap = equity - heldValue;
      if (gap < BUY_SLICE) return [];
      const order: BuyInput = {
        side: "buy",
        symbol: ASSET,
        notional_quote_units: BUY_SLICE,
        max_slippage_bps: SLIPPAGE_CAP_BPS,
      };
      return [order];
    }

    if (!this.fullyInvested && held !== undefined && heldValue > 0n) {
      // Sell toward flat, one $105 slice per bar.
      if (heldValue <= SELL_SLICE) {
        const all: SellInput = {
          side: "sell",
          symbol: ASSET,
          qty: held.qty,
          max_slippage_bps: SLIPPAGE_CAP_BPS,
        };
        return [all];
      }
      const part: SellInput = {
        side: "sell",
        symbol: ASSET,
        qty: this.baseQty(SELL_SLICE, close),
        max_slippage_bps: SLIPPAGE_CAP_BPS,
      };
      return [part];
    }

    return [];
  }
}

let bot: SwingBot | null = null;

await runBars({
  onHello(state) {
    bot = new SwingBot(state);
  },
  onBatch(state, batch) {
    if (bot === null) throw new Error("batch arrived before hello");
    return bot.decide(state, batch);
  },
});
