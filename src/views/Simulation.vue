<template>
  <div class="simulation">
    <div class="simulation-layout">
      <aside class="control-panel">
        <div class="panel-section">
          <h3>工艺参数配置</h3>
          <div class="form-group">
            <label>模具材料</label>
            <select v-model="form.material">
              <option value="P20">P20 模具钢</option>
              <option value="H13">H13 热作钢</option>
              <option value="S136">S136 不锈钢</option>
              <option value="718H">718H 预硬钢</option>
            </select>
          </div>
          <div class="form-group">
            <label>初始熔体温度 (°C)</label>
            <input type="number" v-model.number="form.meltTemperature" min="180" max="350" />
          </div>
          <div class="form-group">
            <label>模具初始温度 (°C)</label>
            <input type="number" v-model.number="form.moldTemperature" min="20" max="120" />
          </div>
          <div class="form-group">
            <label>冷却时间 (秒)</label>
            <input type="number" v-model.number="form.coolingTime" min="1" max="300" />
          </div>
          <div class="form-group">
            <label>冷却水温度 (°C)</label>
            <input type="number" v-model.number="form.coolantTemperature" min="5" max="50" />
          </div>
        </div>
        <div class="panel-section">
          <h3>求解器设置</h3>
          <div class="form-group">
            <label>网格精度</label>
            <select v-model="form.gridPrecision">
              <option value="low">低精度 (快速)</option>
              <option value="medium" selected>中等精度</option>
              <option value="high">高精度</option>
              <option value="extreme">极高精度</option>
            </select>
          </div>
          <div class="form-group">
            <label>时间步长 (秒)</label>
            <input type="number" v-model.number="form.timeStep" min="0.1" max="5" step="0.1" />
          </div>
        </div>
        <div class="action-buttons">
          <div v-if="saveMessage" class="save-message" :class="messageType">
            {{ saveMessage }}
          </div>
          <button class="btn primary" @click="startSimulation" :disabled="isSimulating">
            {{ isSimulating ? '模拟中...' : '开始模拟' }}
          </button>
          <button class="btn secondary" @click="saveParameters" :disabled="isSimulating || isSaving">
            {{ isSaving ? '保存中...' : '保存参数' }}
          </button>
        </div>
      </aside>
      <main class="visualization-area">
        <div class="visualization-header">
          <h3>实时温度场可视化</h3>
          <div class="view-controls">
            <button class="view-btn" :class="{ active: viewMode === 'temperature' }" @click="viewMode = 'temperature'">
              温度分布
            </button>
            <button class="view-btn" :class="{ active: viewMode === 'stress' }" @click="viewMode = 'stress'">
              热应力
            </button>
          </div>
        </div>
        <div class="canvas-container">
          <TemperatureVisualizer 
            :temperature-field="temperatureField"
            :stress-field="stressField"
            :view-mode="viewMode"
            :is-simulating="isSimulating"
          />
        </div>
        <div class="status-bar">
          <div class="status-item">
            <span class="status-label">模拟进度:</span>
            <span class="status-value">{{ simulationProgress }}%</span>
          </div>
          <div class="status-item">
            <span class="status-label">最高温度:</span>
            <span class="status-value">{{ maxTemperature }}°C</span>
          </div>
          <div class="status-item">
            <span class="status-label">最大应力:</span>
            <span class="status-value">{{ maxStress }} MPa</span>
          </div>
          <div class="status-item">
            <span class="status-label">时间步:</span>
            <span class="status-value">{{ currentStep }}/{{ totalSteps }}</span>
          </div>
        </div>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, toRaw } from 'vue'
import type { ProcessParameters } from '@/types'
import TemperatureVisualizer from '@/components/TemperatureVisualizer.vue'
import { useSimulationStore } from '@/stores/simulation'

const form = reactive<ProcessParameters>({
  material: 'P20',
  meltTemperature: 260,
  moldTemperature: 60,
  coolingTime: 30,
  coolantTemperature: 20,
  gridPrecision: 'medium',
  timeStep: 0.5
})

const viewMode = ref<'temperature' | 'stress'>('temperature')
const isSimulating = ref(false)
const simulationProgress = ref(0)
const currentStep = ref(0)
const totalSteps = ref(0)
const isSaving = ref(false)
const saveMessage = ref('')
const messageType = ref<'success' | 'error' | ''>('')

const simulationStore = useSimulationStore()

const temperatureField = computed(() => simulationStore.temperatureField)
const stressField = computed(() => simulationStore.stressField)
const maxTemperature = computed(() => simulationStore.maxTemperature)
const maxStress = computed(() => simulationStore.maxStress)

const showMessage = (message: string, type: 'success' | 'error') => {
  saveMessage.value = message
  messageType.value = type
  setTimeout(() => {
    saveMessage.value = ''
    messageType.value = ''
  }, 3000)
}

const startSimulation = async () => {
  if (isSimulating.value) return
  
  isSimulating.value = true
  simulationProgress.value = 0
  currentStep.value = 0
  totalSteps.value = Math.ceil(form.coolingTime / form.timeStep)
  
  await simulationStore.startSimulation({
    material: form.material,
    meltTemperature: form.meltTemperature,
    moldTemperature: form.moldTemperature,
    coolingTime: form.coolingTime,
    coolantTemperature: form.coolantTemperature,
    gridPrecision: form.gridPrecision,
    timeStep: form.timeStep
  })
  
  const progressInterval = setInterval(() => {
    if (simulationProgress.value < 100) {
      simulationProgress.value = Math.min(100, simulationProgress.value + 2)
      currentStep.value = Math.floor((simulationProgress.value / 100) * totalSteps.value)
    } else {
      clearInterval(progressInterval)
      isSimulating.value = false
      currentStep.value = totalSteps.value
    }
  }, 100)
}

const saveParameters = async () => {
  if (isSaving.value) return
  
  isSaving.value = true
  
  try {
    await simulationStore.saveToHistory(toRaw(form))
    showMessage('参数保存成功！可在"工艺对比"中查看', 'success')
  } catch (error) {
    console.error('保存失败:', error)
    showMessage('保存失败，请重试', 'error')
  } finally {
    isSaving.value = false
  }
}

onMounted(() => {
  simulationStore.initializeField(64, 64)
})
</script>

<style scoped>
.simulation {
  width: 100%;
  height: 100%;
}

.simulation-layout {
  display: flex;
  gap: 16px;
  width: 100%;
  height: 100%;
}

.control-panel {
  width: 320px;
  min-width: 320px;
  background-color: var(--surface-color);
  border-radius: 12px;
  padding: 20px;
  box-shadow: var(--shadow-sm);
  border: 1px solid var(--border-color);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.panel-section {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.panel-section h3 {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border-color);
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-group label {
  font-size: 13px;
  color: var(--text-secondary);
}

.form-group input,
.form-group select {
  padding: 8px 12px;
  border: 1px solid var(--border-color);
  border-radius: 6px;
  font-size: 14px;
  color: var(--text-primary);
  background-color: var(--background-color);
  transition: border-color var(--transition-fast);
}

.form-group input:focus,
.form-group select:focus {
  border-color: var(--primary-color);
}

.action-buttons {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: auto;
}

.save-message {
  padding: 10px 12px;
  border-radius: 6px;
  font-size: 13px;
  text-align: center;
}

.save-message.success {
  background-color: rgba(76, 175, 80, 0.1);
  color: #2e7d32;
  border: 1px solid rgba(76, 175, 80, 0.3);
}

.save-message.error {
  background-color: rgba(244, 67, 54, 0.1);
  color: #c62828;
  border: 1px solid rgba(244, 67, 54, 0.3);
}

.btn {
  padding: 12px 16px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 500;
  transition: all var(--transition-fast);
}

.btn.primary {
  background-color: var(--primary-color);
  color: white;
}

.btn.primary:hover:not(:disabled) {
  background-color: #1565c0;
}

.btn.primary:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn.secondary {
  background-color: var(--background-color);
  color: var(--text-primary);
  border: 1px solid var(--border-color);
}

.btn.secondary:hover {
  background-color: var(--surface-color);
  border-color: var(--primary-color);
}

.visualization-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.visualization-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 4px;
}

.visualization-header h3 {
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
}

.view-controls {
  display: flex;
  gap: 8px;
}

.view-btn {
  padding: 6px 16px;
  border-radius: 6px;
  font-size: 13px;
  color: var(--text-secondary);
  background-color: var(--surface-color);
  border: 1px solid var(--border-color);
  transition: all var(--transition-fast);
}

.view-btn:hover {
  color: var(--text-primary);
  border-color: var(--primary-color);
}

.view-btn.active {
  background-color: var(--primary-color);
  color: white;
  border-color: var(--primary-color);
}

.canvas-container {
  flex: 1;
  background-color: var(--surface-color);
  border-radius: 12px;
  border: 1px solid var(--border-color);
  overflow: hidden;
  min-height: 0;
}

.status-bar {
  display: flex;
  gap: 32px;
  padding: 12px 20px;
  background-color: var(--surface-color);
  border-radius: 12px;
  border: 1px solid var(--border-color);
}

.status-item {
  display: flex;
  gap: 8px;
}

.status-label {
  font-size: 13px;
  color: var(--text-secondary);
}

.status-value {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}
</style>
