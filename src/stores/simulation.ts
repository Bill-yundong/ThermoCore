import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { 
  ProcessParameters, 
  TemperatureField, 
  StressField, 
  SimulationHistory,
  TimeSeriesPoint 
} from '@/types'
import { simulationHistoryDB } from '@/utils/database'
import { FEASolver } from '@/utils/feaSolver'
import { initializeTemperatureField, updateTemperatureField } from '@/utils/temperatureSimulator'

export const useSimulationStore = defineStore('simulation', () => {
  const temperatureField = ref<TemperatureField | null>(null)
  const stressField = ref<StressField | null>(null)
  const currentParameters = ref<ProcessParameters | null>(null)
  const isSimulating = ref(false)
  const simulationProgress = ref(0)
  const timeSeriesData = ref<TimeSeriesPoint[]>([])
  const histories = ref<SimulationHistory[]>([])

  const maxTemperature = computed(() => temperatureField.value?.maxValue ?? 0)
  const maxStress = computed(() => stressField.value?.maxStress ?? 0)

  const initializeField = (width: number, height: number) => {
    temperatureField.value = {
      width,
      height,
      data: new Float32Array(width * height),
      maxValue: 0,
      minValue: 0,
      timestamp: Date.now()
    }
    
    stressField.value = {
      width,
      height,
      vonMises: new Float32Array(width * height),
      principalX: new Float32Array(width * height),
      principalY: new Float32Array(width * height),
      maxStress: 0,
      minStress: 0,
      timestamp: Date.now()
    }
    
    timeSeriesData.value = []
  }

  const startSimulation = async (params: ProcessParameters): Promise<void> => {
    if (isSimulating.value) return
    
    isSimulating.value = true
    simulationProgress.value = 0
    currentParameters.value = params
    
    const gridSize = getGridSize(params.gridPrecision)
    
    if (!temperatureField.value || 
        temperatureField.value.width !== gridSize.width || 
        temperatureField.value.height !== gridSize.height) {
      initializeField(gridSize.width, gridSize.height)
    }
    
    if (temperatureField.value) {
      initializeTemperatureField(temperatureField.value, params)
    }
    
    timeSeriesData.value = []
    const totalSteps = Math.ceil(params.coolingTime / params.timeStep)
    
    for (let step = 0; step < totalSteps && isSimulating.value; step++) {
      const currentTime = step * params.timeStep
      
      if (temperatureField.value) {
        updateTemperatureField(temperatureField.value, params, params.timeStep)
        updateStressField(params)
        
        const point: TimeSeriesPoint = {
          time: currentTime,
          maxTemperature: temperatureField.value.maxValue,
          avgTemperature: calculateAverage(temperatureField.value.data),
          maxStress: stressField.value?.maxStress ?? 0,
          avgStress: stressField.value ? calculateAverage(stressField.value.vonMises) : 0
        }
        timeSeriesData.value.push(point)
      }
      
      simulationProgress.value = ((step + 1) / totalSteps) * 100
      
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    
    isSimulating.value = false
    simulationProgress.value = 100
  }

  const stopSimulation = () => {
    isSimulating.value = false
  }

  const updateStressField = (params: ProcessParameters) => {
    if (!temperatureField.value || !stressField.value) return
    
    const alpha = 1.1e-5
    const E = 205e9
    const nu = 0.3
    const T0 = params.moldTemperature
    
    const data = temperatureField.value.data
    const vonMises = stressField.value.vonMises
    const principalX = stressField.value.principalX
    const principalY = stressField.value.principalY
    
    let maxStress = 0
    let minStress = Infinity
    
    for (let i = 0; i < data.length; i++) {
      const deltaT = data[i] - T0
      const sigma = (E * alpha * deltaT) / (1 - nu)
      
      vonMises[i] = Math.abs(sigma) / 1e6
      principalX[i] = sigma / 1e6
      principalY[i] = sigma / 1e6
      
      maxStress = Math.max(maxStress, vonMises[i])
      minStress = Math.min(minStress, vonMises[i])
    }
    
    stressField.value.maxStress = maxStress
    stressField.value.minStress = minStress
    stressField.value.timestamp = Date.now()
  }

  const getGridSize = (precision: string) => {
    switch (precision) {
      case 'low': return { width: 32, height: 32 }
      case 'medium': return { width: 64, height: 64 }
      case 'high': return { width: 128, height: 128 }
      case 'extreme': return { width: 256, height: 256 }
      default: return { width: 64, height: 64 }
    }
  }

  const calculateAverage = (data: Float32Array): number => {
    if (data.length === 0) return 0
    let sum = 0
    for (let i = 0; i < data.length; i++) {
      sum += data[i]
    }
    return sum / data.length
  }

  const serializeForStorage = <T>(obj: T): T => {
    return JSON.parse(JSON.stringify(obj))
  }

  const serializeTemperatureField = (field: TemperatureField) => {
    return {
      width: field.width,
      height: field.height,
      data: Array.from(field.data),
      maxValue: field.maxValue,
      minValue: field.minValue,
      timestamp: field.timestamp
    }
  }

  const serializeStressField = (field: StressField) => {
    return {
      width: field.width,
      height: field.height,
      vonMises: Array.from(field.vonMises),
      principalX: Array.from(field.principalX),
      principalY: Array.from(field.principalY),
      maxStress: field.maxStress,
      minStress: field.minStress,
      timestamp: field.timestamp
    }
  }

  const saveToHistory = async (params: ProcessParameters): Promise<void> => {
    const history = {
      id: crypto.randomUUID(),
      name: `模拟 ${new Date().toLocaleString()}`,
      createdAt: new Date().toISOString(),
      parameters: serializeForStorage(params),
      maxTemperature: maxTemperature.value,
      maxStress: maxStress.value,
      coolingTime: params.coolingTime,
      temperatureFieldData: temperatureField.value ? serializeTemperatureField(temperatureField.value) : undefined,
      stressFieldData: stressField.value ? serializeStressField(stressField.value) : undefined,
      timeSeriesData: serializeForStorage(timeSeriesData.value)
    }
    
    await simulationHistoryDB.save(history as unknown as SimulationHistory)
    histories.value.push(history as unknown as SimulationHistory)
  }

  const getAllHistories = async (): Promise<SimulationHistory[]> => {
    histories.value = await simulationHistoryDB.getAll()
    return histories.value
  }

  const getHistoryById = async (id: string): Promise<SimulationHistory | undefined> => {
    return await simulationHistoryDB.getById(id)
  }

  const deleteHistory = async (id: string): Promise<void> => {
    await simulationHistoryDB.delete(id)
    const index = histories.value.findIndex(h => h.id === id)
    if (index > -1) {
      histories.value.splice(index, 1)
    }
  }

  const runFEAAnalysis = async (params: ProcessParameters): Promise<void> => {
    const feaSolver = new FEASolver()
    
    const gridSize = getGridSize(params.gridPrecision)
    
    const config = {
      gridSize: { x: gridSize.width, y: gridSize.height },
      timeStep: params.timeStep,
      totalSteps: Math.ceil(params.coolingTime / params.timeStep),
      convergenceTolerance: 1e-6,
      maxIterations: 1000,
      boundaryConditions: [
        {
          type: 'temperature' as const,
          region: { x: 0, y: 0, width: gridSize.width, height: 10 },
          value: params.coolantTemperature
        },
        {
          type: 'temperature' as const,
          region: { x: 0, y: gridSize.height - 10, width: gridSize.width, height: 10 },
          value: params.coolantTemperature
        }
      ]
    }
    
    const result = await feaSolver.solveHeatTransfer(params, config)
    
    if (result.success && result.temperatureField) {
      temperatureField.value = result.temperatureField
      updateStressField(params)
    }
  }

  return {
    temperatureField,
    stressField,
    currentParameters,
    isSimulating,
    simulationProgress,
    timeSeriesData,
    histories,
    maxTemperature,
    maxStress,
    initializeField,
    startSimulation,
    stopSimulation,
    saveToHistory,
    getAllHistories,
    getHistoryById,
    deleteHistory,
    runFEAAnalysis
  }
})
