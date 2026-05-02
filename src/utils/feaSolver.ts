import type { 
  ProcessParameters, 
  FEAConfig, 
  FEAResult, 
  TemperatureField,
  StressField
} from '@/types'

export class FEASolver {
  private isInitialized: boolean = false

  constructor() {
    this.initialize()
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) return
    
    try {
      console.log('FEASolver: Initializing (simulating WebAssembly module)...')
      await this.simulateWasmLoad()
      this.isInitialized = true
      console.log('FEASolver: Initialized successfully')
    } catch (error) {
      console.error('FEASolver: Initialization failed:', error)
      throw error
    }
  }

  private async simulateWasmLoad(): Promise<void> {
    await new Promise(resolve => setTimeout(resolve, 100))
  }

  async solveHeatTransfer(
    params: ProcessParameters,
    config: FEAConfig
  ): Promise<FEAResult> {
    const startTime = performance.now()
    
    if (!this.isInitialized) {
      await this.initialize()
    }
    
    try {
      console.log('FEASolver: Starting heat transfer analysis...')
      console.log('FEASolver: Grid size:', config.gridSize)
      console.log('FEASolver: Total steps:', config.totalSteps)
      
      const temperatureField = await this.simulateHeatTransfer(params, config)
      const stressField = this.calculateThermalStress(temperatureField, params)
      
      const computationTime = performance.now() - startTime
      
      console.log('FEASolver: Analysis completed in', computationTime.toFixed(2), 'ms')
      
      return {
        success: true,
        temperatureField,
        stressField,
        computationTime
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        computationTime: performance.now() - startTime
      }
    }
  }

  private async simulateHeatTransfer(
    params: ProcessParameters,
    config: FEAConfig
  ): Promise<TemperatureField> {
    const { x: width, y: height } = config.gridSize
    const data = new Float32Array(width * height)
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
          data[idx] = meltTemp * (0.8 + Math.random() * 0.2)
        } else if (dist < radius + 10) {
          const factor = (dist - radius) / 10
          data[idx] = meltTemp * (1 - factor * 0.5) + moldTemp * factor * 0.5
        } else {
          data[idx] = moldTemp + (Math.random() - 0.5) * 5
        }
        
        const isBoundary = y < 5 || y > height - 6 || x < 5 || x > width - 6
        if (isBoundary) {
          data[idx] = coolantTemp + (moldTemp - coolantTemp) * 0.3
        }
      }
    }
    
    const numSteps = Math.min(config.totalSteps, 50)
    const k = this.getThermalDiffusivity(params.material)
    
    for (let step = 0; step < numSteps; step++) {
      const newData = new Float32Array(width * height)
      
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const idx = y * width + x
          
          const left = x > 0 ? data[idx - 1] : coolantTemp
          const right = x < width - 1 ? data[idx + 1] : coolantTemp
          const top = y > 0 ? data[idx - width] : coolantTemp
          const bottom = y < height - 1 ? data[idx + width] : coolantTemp
          
          const laplacian = (left + right + top + bottom - 4 * data[idx])
          newData[idx] = data[idx] + k * 0.01 * laplacian
          
          newData[idx] = Math.max(coolantTemp, newData[idx])
          newData[idx] = Math.min(meltTemp, newData[idx])
          
          const isBoundary = y < 3 || y > height - 4 || x < 3 || x > width - 4
          if (isBoundary) {
            newData[idx] = newData[idx] * 0.95 + coolantTemp * 0.05
          }
        }
      }
      
      data.set(newData)
      
      if (step % 10 === 9) {
        await new Promise(resolve => setTimeout(resolve, 10))
      }
    }
    
    let maxValue = -Infinity
    let minValue = Infinity
    for (let i = 0; i < data.length; i++) {
      maxValue = Math.max(maxValue, data[i])
      minValue = Math.min(minValue, data[i])
    }
    
    return {
      width,
      height,
      data,
      maxValue,
      minValue,
      timestamp: Date.now()
    }
  }

  private calculateThermalStress(
    tempField: TemperatureField,
    params: ProcessParameters
  ): StressField {
    const { width, height } = tempField
    const vonMises = new Float32Array(width * height)
    const principalX = new Float32Array(width * height)
    const principalY = new Float32Array(width * height)
    
    const alpha = 1.1e-5
    const E = 205e9
    const nu = 0.3
    const T0 = params.moldTemperature
    
    let maxStress = 0
    let minStress = Infinity
    
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x
        const deltaT = tempField.data[idx] - T0
        
        const sigma = (E * alpha * deltaT) / (1 - nu)
        
        vonMises[idx] = Math.abs(sigma) / 1e6
        principalX[idx] = sigma / 1e6
        principalY[idx] = sigma / 1e6
        
        maxStress = Math.max(maxStress, vonMises[idx])
        minStress = Math.min(minStress, vonMises[idx])
      }
    }
    
    return {
      width,
      height,
      vonMises,
      principalX,
      principalY,
      maxStress,
      minStress,
      timestamp: Date.now()
    }
  }

  private getThermalDiffusivity(material: string): number {
    const diffusivities: Record<string, number> = {
      'P20': 1.17,
      'H13': 0.85,
      'S136': 0.45,
      '718H': 1.05
    }
    return diffusivities[material] || 1.0
  }

  isReady(): boolean {
    return this.isInitialized
  }

  async destroy(): Promise<void> {
    this.isInitialized = false
    console.log('FEASolver: Destroyed')
  }
}

export function generateMockFEAResult(
  params: ProcessParameters,
  gridSize: { x: number; y: number }
): FEAResult {
  const width = gridSize.x
  const height = gridSize.y
  
  const tempData = new Float32Array(width * height)
  const meltTemp = params.meltTemperature
  const moldTemp = params.moldTemperature
  const coolantTemp = params.coolantTemperature
  
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x
      const centerDist = Math.sqrt(
        Math.pow(x - width / 2, 2) + Math.pow(y - height / 2, 2)
      )
      const maxDist = Math.min(width, height) / 2
      
      const normalizedDist = centerDist / maxDist
      
      if (normalizedDist < 0.5) {
        tempData[idx] = meltTemp * (0.7 + (0.5 - normalizedDist) * 0.6)
      } else if (normalizedDist < 0.8) {
        tempData[idx] = meltTemp * 0.7 - (normalizedDist - 0.5) * (meltTemp - moldTemp) * 0.5
      } else {
        tempData[idx] = moldTemp + (moldTemp - coolantTemp) * 0.3 * (1 - normalizedDist) / 0.2
      }
      
      const isEdge = x < 3 || x > width - 4 || y < 3 || y > height - 4
      if (isEdge) {
        tempData[idx] = tempData[idx] * 0.9 + coolantTemp * 0.1
      }
    }
  }
  
  const temperatureField: TemperatureField = {
    width,
    height,
    data: tempData,
    maxValue: Math.max(...tempData),
    minValue: Math.min(...tempData),
    timestamp: Date.now()
  }
  
  const stressData = new Float32Array(width * height)
  const alpha = 1.1e-5
  const E = 205e9
  const nu = 0.3
  
  for (let i = 0; i < tempData.length; i++) {
    const deltaT = tempData[i] - params.moldTemperature
    stressData[i] = Math.abs((E * alpha * deltaT) / (1 - nu)) / 1e6
  }
  
  const stressField: StressField = {
    width,
    height,
    vonMises: stressData,
    principalX: stressData.map(s => s * 0.9),
    principalY: stressData.map(s => s * 0.85),
    maxStress: Math.max(...stressData),
    minStress: Math.min(...stressData),
    timestamp: Date.now()
  }
  
  return {
    success: true,
    temperatureField,
    stressField,
    computationTime: Math.random() * 100 + 50
  }
}
