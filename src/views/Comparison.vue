<template>
  <div class="comparison">
    <div class="comparison-layout">
      <aside class="comparison-list">
        <div class="list-header">
          <h3>已保存的工艺参数</h3>
          <button class="btn small" @click="loadAllHistories">
            刷新
          </button>
        </div>
        <div class="parameter-list">
          <div 
            v-for="item in histories" 
            :key="item.id" 
            class="parameter-item"
            :class="{ selected: selectedIds.includes(item.id) }"
            @click="toggleSelection(item.id)"
          >
            <div class="item-header">
              <div class="item-checkbox" :class="{ checked: selectedIds.includes(item.id) }">
                <svg v-if="selectedIds.includes(item.id)" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
              </div>
              <div class="item-info">
                <span class="item-name">{{ item.name || `模拟 #${item.id.slice(-4)}` }}</span>
                <span class="item-date">{{ formatDate(item.createdAt) }}</span>
              </div>
            </div>
            <div class="item-details">
              <div class="detail-row">
                <span class="detail-label">材料:</span>
                <span class="detail-value">{{ item.parameters.material }}</span>
              </div>
              <div class="detail-row">
                <span class="detail-label">熔体温度:</span>
                <span class="detail-value">{{ item.parameters.meltTemperature }}°C</span>
              </div>
              <div class="detail-row">
                <span class="detail-label">最高温度:</span>
                <span class="detail-value">{{ item.maxTemperature }}°C</span>
              </div>
              <div class="detail-row">
                <span class="detail-label">最大应力:</span>
                <span class="detail-value">{{ item.maxStress }} MPa</span>
              </div>
            </div>
          </div>
          <div v-if="histories.length === 0" class="empty-state">
            <p>暂无保存的工艺参数</p>
            <p class="hint">在热力学模拟中运行并保存参数</p>
          </div>
        </div>
        <div class="list-footer">
          <button 
            class="btn primary" 
            :disabled="selectedIds.length < 2"
            @click="startComparison"
          >
            对比分析 ({{ selectedIds.length }}/{{ maxCompare }})
          </button>
        </div>
      </aside>
      <main class="comparison-results">
        <div class="results-header" v-if="comparisonData.length > 0">
          <h3>对比分析结果</h3>
          <div class="results-controls">
            <button class="view-btn" :class="{ active: chartType === 'temperature' }" @click="chartType = 'temperature'">
              温度曲线
            </button>
            <button class="view-btn" :class="{ active: chartType === 'stress' }" @click="chartType = 'stress'">
              应力曲线
            </button>
          </div>
        </div>
        <div class="results-content">
          <div v-if="comparisonData.length > 0" class="comparison-chart">
            <ComparisonChart 
              :comparison-data="comparisonData"
              :chart-type="chartType"
            />
          </div>
          <div v-else class="empty-results">
            <div class="empty-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <path d="M16 16v1a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2"/>
                <polyline points="16 4 22 4 22 10"/>
                <line x1="10" y1="14" x2="21" y2="3"/>
              </svg>
            </div>
            <h3>选择参数进行对比</h3>
            <p>从左侧列表选择至少 2 组工艺参数进行对比分析</p>
          </div>
          <div v-if="comparisonData.length > 0" class="comparison-table">
            <h4>详细数据对比</h4>
            <table>
              <thead>
                <tr>
                  <th>参数名称</th>
                  <th v-for="item in comparisonData" :key="item.id">{{ item.name }}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>模具材料</td>
                  <td v-for="item in comparisonData" :key="`${item.id}-material`">{{ item.parameters.material }}</td>
                </tr>
                <tr>
                  <td>熔体温度</td>
                  <td v-for="item in comparisonData" :key="`${item.id}-melt`">{{ item.parameters.meltTemperature }}°C</td>
                </tr>
                <tr>
                  <td>模具初始温度</td>
                  <td v-for="item in comparisonData" :key="`${item.id}-mold`">{{ item.parameters.moldTemperature }}°C</td>
                </tr>
                <tr>
                  <td>冷却时间</td>
                  <td v-for="item in comparisonData" :key="`${item.id}-cooling`">{{ item.parameters.coolingTime }}s</td>
                </tr>
                <tr class="highlight">
                  <td>最高温度</td>
                  <td v-for="item in comparisonData" :key="`${item.id}-maxT`">
                    <span :class="getHighlightClass(item.maxTemperature, 'maxTemperature')">
                      {{ item.maxTemperature }}°C
                    </span>
                  </td>
                </tr>
                <tr class="highlight">
                  <td>最大应力</td>
                  <td v-for="item in comparisonData" :key="`${item.id}-maxS`">
                    <span :class="getHighlightClass(item.maxStress, 'maxStress')">
                      {{ item.maxStress }} MPa
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useSimulationStore } from '@/stores/simulation'
import type { SimulationHistory } from '@/types'
import ComparisonChart from '@/components/ComparisonChart.vue'

const simulationStore = useSimulationStore()
const histories = ref<SimulationHistory[]>([])
const selectedIds = ref<string[]>([])
const comparisonData = ref<SimulationHistory[]>([])
const chartType = ref<'temperature' | 'stress'>('temperature')
const maxCompare = 4

const loadAllHistories = async () => {
  histories.value = await simulationStore.getAllHistories()
}

const toggleSelection = (id: string) => {
  const index = selectedIds.value.indexOf(id)
  if (index > -1) {
    selectedIds.value.splice(index, 1)
  } else if (selectedIds.value.length < maxCompare) {
    selectedIds.value.push(id)
  }
}

const startComparison = () => {
  comparisonData.value = selectedIds.value
    .map(id => histories.value.find(h => h.id === id))
    .filter(Boolean) as SimulationHistory[]
}

const formatDate = (date: Date): string => {
  const d = new Date(date)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const getHighlightClass = (value: number, field: 'maxTemperature' | 'maxStress'): string => {
  if (comparisonData.value.length < 2) return ''
  
  const values = comparisonData.value.map(item => item[field])
  const min = Math.min(...values)
  const max = Math.max(...values)
  
  if (value === min && min !== max) {
    return 'best'
  }
  if (value === max && min !== max) {
    return 'worst'
  }
  return ''
}

onMounted(() => {
  loadAllHistories()
})
</script>

<style scoped>
.comparison {
  width: 100%;
  height: 100%;
}

.comparison-layout {
  display: flex;
  gap: 16px;
  width: 100%;
  height: 100%;
}

.comparison-list {
  width: 360px;
  min-width: 360px;
  background-color: var(--surface-color);
  border-radius: 12px;
  border: 1px solid var(--border-color);
  display: flex;
  flex-direction: column;
}

.list-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid var(--border-color);
}

.list-header h3 {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.btn.small {
  padding: 6px 12px;
  font-size: 12px;
  border-radius: 6px;
  background-color: var(--background-color);
  color: var(--text-primary);
  border: 1px solid var(--border-color);
}

.btn.small:hover {
  background-color: var(--surface-color);
  border-color: var(--primary-color);
}

.parameter-list {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.parameter-item {
  padding: 12px;
  border-radius: 8px;
  border: 1px solid var(--border-color);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.parameter-item:hover {
  border-color: var(--primary-color);
  background-color: rgba(25, 118, 210, 0.02);
}

.parameter-item.selected {
  border-color: var(--primary-color);
  background-color: rgba(25, 118, 210, 0.05);
  box-shadow: 0 0 0 2px rgba(25, 118, 210, 0.2);
}

.item-header {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 8px;
}

.item-checkbox {
  width: 18px;
  height: 18px;
  border-radius: 4px;
  border: 2px solid var(--border-color);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: all var(--transition-fast);
}

.item-checkbox.checked {
  background-color: var(--primary-color);
  border-color: var(--primary-color);
  color: white;
}

.item-checkbox svg {
  width: 12px;
  height: 12px;
}

.item-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  overflow: hidden;
}

.item-name {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.item-date {
  font-size: 11px;
  color: var(--text-secondary);
}

.item-details {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px 12px;
  padding-left: 28px;
}

.detail-row {
  display: flex;
  gap: 4px;
  font-size: 12px;
}

.detail-label {
  color: var(--text-secondary);
}

.detail-value {
  color: var(--text-primary);
  font-weight: 500;
}

.empty-state {
  text-align: center;
  padding: 40px 20px;
  color: var(--text-secondary);
}

.empty-state .hint {
  font-size: 12px;
  margin-top: 8px;
}

.list-footer {
  padding: 16px 20px;
  border-top: 1px solid var(--border-color);
}

.list-footer .btn {
  width: 100%;
  padding: 12px;
  border-radius: 8px;
}

.list-footer .btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.comparison-results {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.results-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 4px;
}

.results-header h3 {
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
}

.results-controls {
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

.results-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 0;
}

.comparison-chart {
  flex: 1;
  background-color: var(--surface-color);
  border-radius: 12px;
  border: 1px solid var(--border-color);
  overflow: hidden;
  min-height: 300px;
}

.empty-results {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background-color: var(--surface-color);
  border-radius: 12px;
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
}

.empty-icon {
  width: 64px;
  height: 64px;
  margin-bottom: 16px;
  opacity: 0.4;
}

.empty-icon svg {
  width: 100%;
  height: 100%;
}

.empty-results h3 {
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 8px;
}

.empty-results p {
  font-size: 14px;
  color: var(--text-secondary);
}

.comparison-table {
  background-color: var(--surface-color);
  border-radius: 12px;
  border: 1px solid var(--border-color);
  padding: 16px 20px;
}

.comparison-table h4 {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 12px;
}

.comparison-table table {
  width: 100%;
  border-collapse: collapse;
}

.comparison-table th,
.comparison-table td {
  padding: 10px 12px;
  text-align: left;
  font-size: 13px;
  border-bottom: 1px solid var(--border-color);
}

.comparison-table th {
  font-weight: 600;
  color: var(--text-secondary);
  background-color: var(--background-color);
}

.comparison-table td:first-child {
  color: var(--text-secondary);
}

.comparison-table tr.highlight td:first-child {
  font-weight: 600;
  color: var(--text-primary);
}

.comparison-table tr:last-child td {
  border-bottom: none;
}

.best {
  color: var(--success-color);
  font-weight: 600;
}

.worst {
  color: var(--error-color);
  font-weight: 600;
}
</style>
