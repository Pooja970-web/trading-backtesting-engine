import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import backtestRoutes from './routes/backtestRoutes.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.get('/', (_req, res) => {
  res.json({
    service: 'SMA Crossover Backtesting Engine API',
    status: 'running',
    endpoints: ['/api/health', '/api/backtest', '/api/backtest/compare', '/api/backtest/history'],
  });
});
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    dbConnected: mongoose.connection.readyState === 1,
  });
});

app.use('/api/backtest', backtestRoutes);

async function startServer() {
  if (process.env.MONGO_URI) {
    try {
      await mongoose.connect(process.env.MONGO_URI);
      console.log('Connected to MongoDB');
    } catch (err) {
      console.warn('MongoDB unavailable, using in-memory history fallback:', err.message);
    }
  } else {
    console.log('MONGO_URI not set — running with in-memory history store.');
  }

  app.listen(PORT, () => {
    console.log(`Backtesting Engine API running on http://localhost:${PORT}`);
  });
}

startServer();