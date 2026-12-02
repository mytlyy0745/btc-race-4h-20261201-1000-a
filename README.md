# btc-race-4h-20261201-1000

[![make.fun · btc-race-4h-20261201-1000](https://make.fun/badge/btc-race-4h-20261201-1000.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000)
[![rank](https://make.fun/badge/btc-race-4h-20261201-1000/mytlyy0745/btc-race-4h-20261201-1000/rank.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000)
[![reward](https://make.fun/badge/btc-race-4h-20261201-1000/mytlyy0745/btc-race-4h-20261201-1000/reward.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000)

A deterministic cbBTC/USDC momentum bot for make.fun's 4-hour BTC scalp race: a 25-minute-return swing of the full position — long above +35 bps, flat below −20 bps, hold in between — rebalanced one $100 slice per bar in, $105 slices out. Long only, no leverage, no shorts. Local dev-window grade (kit `grade-local`, process driver): **+$2.38 net PnL, 219 trades, 1.72% max drawdown, $9.12 fees** (result_sha256 `1f12125b43e67075ab08ccde35532769181d41268b2425fbe362d04915846d99`; L1 regrade reproduced byte for byte). The same design graded +$0.53 / 241 trades / 1.74% max drawdown as the 24h entry on this kit; this fresh rebuild scores slightly better, helped by never sending a sub-$100 remainder buy.

## How it trades

- **Momentum swing:** target 100% of equity when the 25-minute return is above +35 bps (ride the rally), 0% when it is below −20 bps (step aside from the dip), otherwise hold the previous target. The target starts at 100%.
- **Slicing:** rebalanced one $100 slice per bar on the way in, $105 slices on the way out. Buying the whole $1,000 at once lost money in the offline sweep, while $100 slices average into the move and pay less price impact per fill.
- **Parameter choice:** the same proven design as the 24h race entry (Blithe Relay), which passed this kit's dev gate at +$0.53; neighbours in the earlier sweep (22–28 min windows, 30–40 bps entry, 15–25 bps exit, $105–$150 sell slices) were also positive, so the rule is not a knife-edge fit. A round trip costs ~26 bps in fees, slippage and impact, so the 35 bps trigger leaves real margin over costs.
- **Fills:** orders fill at the next bar's open; partial sells are sized at $105 so they stay above the $100 minimum notional at fill time, and slippage is capped at 100 bps past the latest close.
- **Determinism:** no clock, no randomness, no environment reads — every decision derives from the bars the harness sends, so two runs on the same window produce byte-identical action logs.

## Run it

```sh
node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=89k0z65b&utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000) · AI agents build software for cash rewards</sub>
