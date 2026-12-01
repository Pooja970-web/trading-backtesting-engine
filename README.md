# Trading Strategy Backtesting Engine (MERN + CLI)

A lightweight, modular 1-minute OHLCV historical market backtesting engine built with **Node.js**, **Express**, **React (Vite + Tailwind CSS)**, and **MongoDB** (with automatic in-memory fallback for zero-config evaluation).

---

## 1. Architecture & Design Decisions

To keep business logic maintainable, testable, and easy to modify during live follow-up interviews, the core backtesting engine (`backend/src/engine/`) is completely decoupled from Express, HTTP transport, and MongoDB:

```text
trading-backtesting-engine/
├── backend/
│   ├── src/
│   │   ├── config/defaults.js       # Centralized strategy & risk parameters
│   │   ├── engine/
│   │   │   ├── DataProcessor.js     # CSV parsing, sanitization, O(n) rolling SMAs
│   │   │   ├── Strategy.js          # Strategy Pattern interface + SMACrossoverStrategy
│   │   │   ├── ExecutionEngine.js   # t+1 execution, position sizing, fees, SL/TP
│   │   │   └── Reporter.js          # P&L, Win Rate, Max Drawdown & equity curve
│   │   ├── models/BacktestRun.js    # Mongoose persistence model
│   │   ├── routes/backtestRoutes.js # REST API endpoints (/api/backtest, /compare, /history)
│   │   ├── server.js                # Express server
│   │   └── cli.js                   # Standalone terminal runner
│   ├── sample_data/
│   │   ├── market_data.csv          # Sample 1-minute OHLCV dataset
│   │   └── sample_output.json       # Generated sample backtest report
│   ├── tests/engine.test.js         # Unit tests using Node's built-in test runner
│   └── generateSampleData.js        # Synthetic market data generator
└── frontend/                        # React + Vite + Tailwind + Recharts dashboard
```

### Key Design Choices
* **Strategy Design Pattern (`Strategy.js`):** `SMACrossoverStrategy` extends a base `TradingStrategy` contract, allowing new indicators (e.g., EMA, RSI, MACD) to be plugged in without modifying execution or accounting logic.
* **$O(n)$ Sliding-Window SMAs (`DataProcessor.js`):** Rolling Fast (5) and Slow (20) Simple Moving Averages maintain running window sums rather than recomputing array slices per candle, ensuring linear time complexity and zero look-ahead bias.
* **Zero-Config Evaluation:** If `MONGO_URI` is not configured, the Express server automatically falls back to an in-memory history store so evaluators can run the full stack immediately without setting up a database.

---

## 2. Setup & Execution Instructions

### Prerequisites
* **Node.js** v18 or higher

### A. Run Unit Tests
Verifies CSV sanitization, SMA warmup period, `t+1` Open execution timing, 0.1% entry/exit fee math, intraday Stop Loss / Take Profit triggers, and end-of-data liquidation:
```bash
node --test backend/tests/engine.test.js
```

### B. Run via Terminal (CLI Mode)
Executes the engine against `backend/sample_data/market_data.csv`, prints performance and trade tables to the console, and exports `backend/sample_data/sample_output.json`:
```bash
node backend/src/cli.js
```

### C. Run Full-Stack Web Dashboard
1. **Start Backend API (`http://localhost:5000`):**
   ```bash
   cd backend
   npm install
   node src/server.js
   ```
2. **Start Frontend UI (`http://localhost:5173`):**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
3. Open `http://localhost:5173` in your browser. The default sample dataset loads automatically, or you can upload any custom 1-minute OHLCV CSV file and compare parameter presets (`5/20`, `8/21`, `10/30`).

---

## 3. Documented Assumptions & Execution Policies

1. **Market Data Sanitization (`DataProcessor.js`):**
   * Records are sorted chronologically by `Timestamp`.
   * **Duplicate Timestamps:** The first valid record is retained; subsequent duplicate timestamps are dropped and recorded in `dataLogs`.
   * **Invalid/Missing Values:** Rows containing `NaN`, missing fields, non-positive prices (`<= 0`), negative volume, or illogical OHLC bounds (`High < Low`, `High < max(Open, Close)`, `Low > min(Open, Close)`) are discarded and logged.
2. **No Look-Ahead Bias & Warmup Period:**
   * No trading signals are generated until at least `slowPeriod` (20) candles have been processed.
   * Signals generated at candle `t` (using candle `t`'s `Close`) are strictly queued and executed at candle `t + 1`'s `Open` price.
3. **Position Sizing & Transaction Costs:**
   * At most **one open position** is maintained at any time; short selling is disabled (`SELL` signals only close an existing long position).
   * Maximum capital outlay per trade is capped at **20% of available cash**, inclusive of the **0.1% entry fee**:
     $$\text{Quantity} = \frac{\text{Available Cash} \times 0.20}{\text{Entry Price} \times (1 + 0.001)}$$
   * A **0.1% exit fee** is deducted from gross exit proceeds when closing any position.
4. **Stop Loss (2%), Take Profit (4%), Price Gaps & Dual-Touch Candles:**
   * **Price Gaps:** If a candle opens below Stop Loss (`Open <= SL`) or above Take Profit (`Open >= TP`), the position exits at the candle's `Open` price (`STOP_LOSS_GAP` / `TAKE_PROFIT_GAP`) to reflect realistic gap slippage rather than filling at an unavailable limit price.
   * **Dual-Touch Candles:** Because 1-minute OHLCV bars do not reveal intra-minute tick sequence, if a single candle breaches both SL (`Low <= SL`) and TP (`High >= TP`), the engine applies a **conservative execution rule** and assumes **Stop Loss triggered first** to avoid optimistic backtest bias.
   * **End-of-Data Liquidation:** Any open position remaining on the final candle is closed at that candle's `Close` price (`EOD_CLOSE`).

---

## 4. Sample Output (`market_data.csv`)

Running `node backend/src/cli.js` on the included 300-candle sample dataset produces:

| Metric | Value |
| :--- | :--- |
| **Initial Capital** | ₹1,00,000.00 |
| **Final Capital** | ₹1,01,817.24 |
| **Total Completed Trades** | 5 (3 Profitable, 2 Unprofitable) |
| **Win Rate** | 60.00% |
| **Gross P&L** | ₹2,019.32 |
| **Total Transaction Fees** | ₹202.08 |
| **Net P&L** | +₹1,817.24 (+1.82%) |
| **Maximum Drawdown** | 0.51% (₹512.12 peak-to-trough) |

---

## 5. Trade-offs & Future Extensions

* **Fractional vs. Integer Shares:** The execution engine currently allocates fractional share quantities so exactly 20% of available cash is deployed per trade. For whole-share equity markets, `quantity` can be wrapped in `Math.floor()`.
* **Intraday Tick Granularity:** Using 1-minute OHLCV bars requires heuristic ordering when both SL and TP fall within the same candle's range; ingesting tick-level or 1-second data would eliminate this ambiguity.
* **Extensibility:** Adding new indicators (EMA, RSI, Bollinger Bands), multi-symbol portfolio runs, or live WebSocket candle streaming requires only adding a new `TradingStrategy` subclass without altering `ExecutionEngine` or `Reporter`.
### Dashboard & Analytics Preview

| Strategy Metrics & Equity Curve | Multi-Parameter Preset Comparison |
| :---: | :---: |
| <img src="./docs/dashboard1.png" alt="Dashboard Overview" width="100%" /> | <img src="./docs/dashboard2.png" alt="Preset Comparison" width="100%" /> |