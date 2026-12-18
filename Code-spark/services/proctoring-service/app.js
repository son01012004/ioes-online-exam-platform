// app.js
const express = require('express');
const cors = require('cors');
const path = require('path');

const config = require('./src/config');
const proctoringRoutes = require('./src/routes/proctoring.routes');
const db = require('./src/models');
const aiService = require('./src/services/ai.service');

const app = express();

// CORS is handled by API Gateway - Disabled to prevent duplicate headers
// const corsOptions = {
//   origin: config.security.corsOrigins,
//   credentials: true,
//   methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
//   allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
// };
// app.use(cors(corsOptions));

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// API Gateway forward /api/proctoring/** (không strip prefix) vào đây.
app.use('/api/proctoring/uploads', express.static(path.resolve(__dirname, 'uploads')));
app.use('/api/proctoring', proctoringRoutes);

app.get('/', (req, res) => {
  res.json({ status: 'Proctoring Service is running' });
});

// Health endpoint chuẩn để probe được bằng HTTP thuần (đồng bộ với
// token-reward / ai-service / leaderboard).
app.get('/health', async (req, res) => {
  let database = 'DOWN';
  try {
    await db.sequelize.authenticate();
    database = 'UP';
  } catch (error) {
    database = `DOWN: ${error.message}`;
  }

  const ai = await aiService.checkHealth();
  res.status(ai ? 200 : 503).json({
    service: 'proctoring-service',
    status: ai ? 'UP' : 'DEGRADED',
    database,
    aiService: ai ? 'UP' : 'DOWN',
    timestamp: new Date().toISOString(),
  });
});

app.get('/ws', (req, res) => {
  res.send('WebSocket endpoint');
});

module.exports = app;