import 'dotenv/config'
import './firebase-admin.js'
import { init as initMqttBridge } from './services/mqttBridge.js'
import express from 'express'
import cors from 'cors'
import authRoutes from './routes/auth.js'
import zonesRoutes from './routes/zones.js'
import plantsRoutes from './routes/plants.js'
import devicesRoutes from './routes/devices.js'
import aiRoutes from './routes/ai.js'
import supportRoutes from './routes/support.js'
import adminRoutes from './routes/admin.js'

const app = express()
const PORT = process.env.PORT || 5000

const origins = (process.env.CLIENT_ORIGIN || 'http://localhost:3000').split(',').map(o => o.trim()).filter(Boolean)
app.use(cors({ origin: origins }))
app.use(express.json())

app.use('/api/auth',      authRoutes)
app.use('/api/zones',     zonesRoutes)
app.use('/api/plants',    plantsRoutes)
app.use('/api/devices',   devicesRoutes)
app.use('/api/ai',        aiRoutes)
app.use('/api/support',   supportRoutes)
app.use('/api/admin',     adminRoutes)

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }))

app.listen(PORT, () => {
  console.log(`GrowNex server running on http://localhost:${PORT}`)
  initMqttBridge()
})
