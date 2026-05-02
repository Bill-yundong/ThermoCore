import type { TemperatureField, ProcessParameters } from '@/types'

export function initializeTemperatureField(
  field: TemperatureField,
  params: ProcessParameters
): void {
  const { width, height, data } = field
  const meltTemp = params.meltTemperature
  const moldTemp = params.moldTemperature
  const coolantTemp = params.coolantTemperature
  
  const centerX = width / 2
  const centerY = height / 2
  const radius = Math.min(width, height) * 0.35
  
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x
      
      const dx = x - centerX
      const dy = y - centerY
      const dist = Math.sqrt(dx * dx + dy * dy)
      
      if (dist < radius) {
        const factor = 1 - (dist / radius) * 0.3
        data[idx] = meltTemp * factor
      } else {
        const edgeFactor = Math.min(1, (dist - radius) / (Math.min(width, height) * 0.15))
        data[idx] = moldTemp + (meltTemp * 0.7 - moldTemp) * (1 - edgeFactor)
      }
      
      const isNearCoolingChannel = 
        (y < 8) || 
        (y > height - 9) ||
        (x < 8) ||
        (x > width - 9)
      
      if (isNearCoolingChannel) {
        const coolFactor = Math.random() * 0.3 + 0.1
        data[idx] = data[idx] * (1 - coolFactor) + coolantTemp * coolFactor
      }
    }
  }
  
  updateTemperatureBounds(field)
}

export function updateTemperatureField(
  field: TemperatureField,
  params: ProcessParameters,
  timeStep: number
): void {
  const { width, height, data } = field
  const newData = new Float32Array(width * height)
  
  const k = getThermalDiffusivity(params.material)
  const dt = timeStep
  const dx = 1.0 / Math.min(width, height)
  const alpha = k * dt / (dx * dx)
  
  const coolantTemp = params.coolantTemperature
  
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x
      
      const left = x > 0 ? data[idx - 1] : coolantTemp
      const right = x < width - 1 ? data[idx + 1] : coolantTemp
      const top = y > 0 ? data[idx - width] : coolantTemp
      const bottom = y < height - 1 ? data[idx + width] : coolantTemp
      
      const laplacian = (left + right + top + bottom - 4 * data[idx])
      
      newData[idx] = data[idx] + alpha * laplacian
      
      newData[idx] = Math.max(coolantTemp, newData[idx])
      
      const isCoolingBoundary = 
        y < 5 || y > height - 6 || 
        x < 5 || x > width - 6
      
      if (isCoolingBoundary) {
        const h = 500
        const rho = 7850
        const cp = 470
        const beta = h * dt / (rho * cp * dx)
        newData[idx] = newData[idx] * (1 - beta) + coolantTemp * beta
      }
      
      const randomDisturbance = (Math.random() - 0.5) * 0.1
      newData[idx] += randomDisturbance
    }
  }
  
  field.data.set(newData)
  field.timestamp = Date.now()
  updateTemperatureBounds(field)
}

function updateTemperatureBounds(field: TemperatureField): void {
  let max = -Infinity
  let min = Infinity
  
  for (let i = 0; i < field.data.length; i++) {
    max = Math.max(max, field.data[i])
    min = Math.min(min, field.data[i])
  }
  
  field.maxValue = max
  field.minValue = min
}

function getThermalDiffusivity(material: string): number {
  const diffusivities: Record<string, number> = {
    'P20': 1.17e-5,
    'H13': 8.5e-6,
    'S136': 4.5e-6,
    '718H': 1.05e-5
  }
  return diffusivities[material] || 1e-5
}

export function calculateTemperatureGradient(
  field: TemperatureField,
  x: number,
  y: number
): { dx: number; dy: number } {
  const { width, height, data } = field
  
  if (x <= 0 || x >= width - 1 || y <= 0 || y >= height - 1) {
    return { dx: 0, dy: 0 }
  }
  
  const idx = y * width + x
  const left = data[idx - 1]
  const right = data[idx + 1]
  const top = data[idx - width]
  const bottom = data[idx + width]
  
  return {
    dx: (right - left) / 2,
    dy: (bottom - top) / 2
  }
}

export function generateTemperatureContour(
  field: TemperatureField,
  levels: number[]
): Array<{ level: number; points: Array<{ x: number; y: number }> }> {
  const contours: Array<{ level: number; points: Array<{ x: number; y: number }> }> = []
  const { width, height, data } = field
  
  for (const level of levels) {
    const points: Array<{ x: number; y: number }> = []
    
    for (let y = 0; y < height - 1; y++) {
      for (let x = 0; x < width - 1; x++) {
        const idx = y * width + x
        const v00 = data[idx]
        const v10 = data[idx + 1]
        const v01 = data[idx + width]
        const v11 = data[idx + width + 1]
        
        const crossings: Array<{ x: number; y: number }> = []
        
        if ((v00 - level) * (v10 - level) < 0) {
          const t = (level - v00) / (v10 - v00)
          crossings.push({ x: x + t, y: y })
        }
        
        if ((v10 - level) * (v11 - level) < 0) {
          const t = (level - v10) / (v11 - v10)
          crossings.push({ x: x + 1, y: y + t })
        }
        
        if ((v11 - level) * (v01 - level) < 0) {
          const t = (level - v11) / (v01 - v11)
          crossings.push({ x: x + 1 - t, y: y + 1 })
        }
        
        if ((v01 - level) * (v00 - level) < 0) {
          const t = (level - v01) / (v00 - v01)
          crossings.push({ x: x, y: y + 1 - t })
        }
        
        if (crossings.length >= 2) {
          points.push(crossings[0], crossings[1])
        }
      }
    }
    
    contours.push({ level, points })
  }
  
  return contours
}
