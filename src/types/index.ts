export interface MaterialProperties {
  id: string
  name: string
  code: string
  density: number
  thermalConductivity: number
  specificHeat: number
  thermalExpansion: number
  youngsModulus: number
  poissonsRatio: number
  meltingPoint: number
  recommendedMeltTemp: {
    min: number
    max: number
  }
}

export interface ProcessParameters {
  material: string
  meltTemperature: number
  moldTemperature: number
  coolingTime: number
  coolantTemperature: number
  gridPrecision: 'low' | 'medium' | 'high' | 'extreme'
  timeStep: number
}

export interface GridParameters {
  width: number
  height: number
  resolution: number
}

export interface TemperatureField {
  width: number
  height: number
  data: Float32Array
  maxValue: number
  minValue: number
  timestamp: number
}

export interface StressField {
  width: number
  height: number
  vonMises: Float32Array
  principalX: Float32Array
  principalY: Float32Array
  maxStress: number
  minStress: number
  timestamp: number
}

export interface FEAConfig {
  gridSize: { x: number; y: number }
  timeStep: number
  totalSteps: number
  convergenceTolerance: number
  maxIterations: number
  boundaryConditions: BoundaryCondition[]
}

export interface BoundaryCondition {
  type: 'temperature' | 'heat_flux' | 'convection'
  region: {
    x: number
    y: number
    width: number
    height: number
  }
  value: number
  heatTransferCoefficient?: number
}

export interface FEAResult {
  success: boolean
  error?: string
  temperatureField?: TemperatureField
  stressField?: StressField
  computationTime: number
}

export interface SimulationHistory {
  id: string
  name?: string
  createdAt: Date
  parameters: ProcessParameters
  maxTemperature: number
  maxStress: number
  coolingTime: number
  temperatureFieldData?: TemperatureField
  stressFieldData?: StressField
  timeSeriesData?: TimeSeriesPoint[]
}

export interface TimeSeriesPoint {
  time: number
  maxTemperature: number
  avgTemperature: number
  maxStress: number
  avgStress: number
}

export interface ComparisonTask {
  id: string
  name: string
  createdAt: Date
  simulationIds: string[]
  parameters: {
    [simulationId: string]: ProcessParameters
  }
  results?: {
    [simulationId: string]: {
      maxTemperature: number
      maxStress: number
      coolingEfficiency: number
    }
  }
}

export type ColorScheme = 'jet' | 'hot' | 'cool' | 'viridis' | 'magma'

export interface DisplaySettings {
  colorScheme: ColorScheme
  tempRange: { min: number; max: number }
  stressRange: { min: number; max: number }
  showContour: boolean
  showVectors: boolean
}

export type ViewMode = 'temperature' | 'stress'

export interface SimulationStatus {
  isRunning: boolean
  progress: number
  currentStep: number
  totalSteps: number
  elapsedTime: number
}
