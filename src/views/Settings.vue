<template>
  <div class="settings">
    <div class="settings-container">
      <div class="settings-section">
        <h3>材料数据库</h3>
        <div class="material-grid">
          <div 
            v-for="material in materials" 
            :key="material.id" 
            class="material-card"
            :class="{ selected: selectedMaterial?.id === material.id }"
            @click="selectMaterial(material)"
          >
            <div class="material-name">{{ material.name }}</div>
            <div class="material-code">{{ material.code }}</div>
            <div class="material-props">
              <span>导热系数: {{ material.thermalConductivity }} W/(m·K)</span>
              <span>比热容: {{ material.specificHeat }} J/(kg·K)</span>
            </div>
          </div>
        </div>
        <div v-if="selectedMaterial" class="material-detail">
          <h4>材料详情</h4>
          <div class="detail-grid">
            <div class="detail-item">
              <span class="detail-label">密度</span>
              <span class="detail-value">{{ selectedMaterial.density }} kg/m³</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">热膨胀系数</span>
              <span class="detail-value">{{ selectedMaterial.thermalExpansion }} /°C</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">杨氏模量</span>
              <span class="detail-value">{{ selectedMaterial.youngsModulus }} GPa</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">泊松比</span>
              <span class="detail-value">{{ selectedMaterial.poissonsRatio }}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">熔点</span>
              <span class="detail-value">{{ selectedMaterial.meltingPoint }}°C</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">推荐工艺温度</span>
              <span class="detail-value">{{ selectedMaterial.recommendedMeltTemp.min }} - {{ selectedMaterial.recommendedMeltTemp.max }}°C</span>
            </div>
          </div>
        </div>
      </div>
      <div class="settings-section">
        <h3>求解器配置</h3>
        <div class="form-layout">
          <div class="form-group">
            <label>默认时间步长 (秒)</label>
            <input type="number" v-model.number="solverSettings.defaultTimeStep" min="0.01" max="10" step="0.01" />
          </div>
          <div class="form-group">
            <label>收敛容差</label>
            <input type="number" v-model.number="solverSettings.convergenceTolerance" min="1e-8" max="1e-3" step="1e-8" />
          </div>
          <div class="form-group">
            <label>最大迭代次数</label>
            <input type="number" v-model.number="solverSettings.maxIterations" min="100" max="10000" step="100" />
          </div>
          <div class="form-group">
            <label>默认网格精度</label>
            <select v-model="solverSettings.defaultGridPrecision">
              <option value="low">低精度</option>
              <option value="medium">中等精度</option>
              <option value="high">高精度</option>
              <option value="extreme">极高精度</option>
            </select>
          </div>
          <div class="form-group">
            <label>启用多线程</label>
            <div class="toggle-wrapper">
              <div class="toggle" :class="{ active: solverSettings.enableMultiThread }" @click="solverSettings.enableMultiThread = !solverSettings.enableMultiThread">
                <div class="toggle-knob"></div>
              </div>
            </div>
          </div>
          <div class="form-group">
            <label>启用 WebGL 加速渲染</label>
            <div class="toggle-wrapper">
              <div class="toggle" :class="{ active: solverSettings.enableWebGL }" @click="solverSettings.enableWebGL = !solverSettings.enableWebGL">
                <div class="toggle-knob"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="settings-section">
        <h3>显示设置</h3>
        <div class="form-layout">
          <div class="form-group">
            <label>温度色标方案</label>
            <select v-model="displaySettings.colorScheme">
              <option value="jet">Jet (彩虹色)</option>
              <option value="hot">Hot (热色)</option>
              <option value="cool">Cool (冷色)</option>
              <option value="viridis">Viridis</option>
              <option value="magma">Magma</option>
            </select>
          </div>
          <div class="form-group">
            <label>温度显示范围 (°C)</label>
            <div class="range-inputs">
              <input type="number" v-model.number="displaySettings.tempRange.min" placeholder="最小" />
              <span>-</span>
              <input type="number" v-model.number="displaySettings.tempRange.max" placeholder="最大" />
            </div>
          </div>
          <div class="form-group">
            <label>应力显示范围 (MPa)</label>
            <div class="range-inputs">
              <input type="number" v-model.number="displaySettings.stressRange.min" placeholder="最小" />
              <span>-</span>
              <input type="number" v-model.number="displaySettings.stressRange.max" placeholder="最大" />
            </div>
          </div>
          <div class="form-group">
            <label>显示等值线</label>
            <div class="toggle-wrapper">
              <div class="toggle" :class="{ active: displaySettings.showContour }" @click="displaySettings.showContour = !displaySettings.showContour">
                <div class="toggle-knob"></div>
              </div>
            </div>
          </div>
          <div class="form-group">
            <label>显示箭头矢量</label>
            <div class="toggle-wrapper">
              <div class="toggle" :class="{ active: displaySettings.showVectors }" @click="displaySettings.showVectors = !displaySettings.showVectors">
                <div class="toggle-knob"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="action-bar">
        <button class="btn secondary" @click="resetSettings">
          恢复默认
        </button>
        <button class="btn primary" @click="saveSettings">
          保存设置
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'

interface Material {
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
  recommendedMeltTemp: { min: number; max: number }
}

const materials = ref<Material[]>([
  {
    id: 'p20',
    name: 'P20 模具钢',
    code: 'P20',
    density: 7850,
    thermalConductivity: 42.5,
    specificHeat: 470,
    thermalExpansion: 1.1e-5,
    youngsModulus: 205,
    poissonsRatio: 0.3,
    meltingPoint: 1500,
    recommendedMeltTemp: { min: 200, max: 280 }
  },
  {
    id: 'h13',
    name: 'H13 热作钢',
    code: 'H13',
    density: 7760,
    thermalConductivity: 28.6,
    specificHeat: 460,
    thermalExpansion: 1.2e-5,
    youngsModulus: 210,
    poissonsRatio: 0.29,
    meltingPoint: 1490,
    recommendedMeltTemp: { min: 220, max: 320 }
  },
  {
    id: 's136',
    name: 'S136 不锈钢',
    code: 'S136',
    density: 7700,
    thermalConductivity: 16.5,
    specificHeat: 500,
    thermalExpansion: 1.05e-5,
    youngsModulus: 195,
    poissonsRatio: 0.28,
    meltingPoint: 1450,
    recommendedMeltTemp: { min: 180, max: 260 }
  },
  {
    id: '718h',
    name: '718H 预硬钢',
    code: '718H',
    density: 7830,
    thermalConductivity: 38.5,
    specificHeat: 480,
    thermalExpansion: 1.15e-5,
    youngsModulus: 200,
    poissonsRatio: 0.3,
    meltingPoint: 1480,
    recommendedMeltTemp: { min: 200, max: 300 }
  }
])

const selectedMaterial = ref<Material | null>(null)

const selectMaterial = (material: Material) => {
  selectedMaterial.value = material
}

const solverSettings = reactive({
  defaultTimeStep: 0.5,
  convergenceTolerance: 1e-6,
  maxIterations: 1000,
  defaultGridPrecision: 'medium',
  enableMultiThread: true,
  enableWebGL: true
})

const displaySettings = reactive({
  colorScheme: 'jet',
  tempRange: { min: 20, max: 300 },
  stressRange: { min: 0, max: 200 },
  showContour: true,
  showVectors: false
})

const resetSettings = () => {
  solverSettings.defaultTimeStep = 0.5
  solverSettings.convergenceTolerance = 1e-6
  solverSettings.maxIterations = 1000
  solverSettings.defaultGridPrecision = 'medium'
  solverSettings.enableMultiThread = true
  solverSettings.enableWebGL = true
  
  displaySettings.colorScheme = 'jet'
  displaySettings.tempRange = { min: 20, max: 300 }
  displaySettings.stressRange = { min: 0, max: 200 }
  displaySettings.showContour = true
  displaySettings.showVectors = false
}

const saveSettings = () => {
  console.log('Saving settings:', { solverSettings, displaySettings })
}
</script>

<style scoped>
.settings {
  width: 100%;
  height: 100%;
  overflow-y: auto;
}

.settings-container {
  max-width: 900px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.settings-section {
  background-color: var(--surface-color);
  border-radius: 12px;
  padding: 24px;
  border: 1px solid var(--border-color);
}

.settings-section h3 {
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 20px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--border-color);
}

.material-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
  margin-bottom: 20px;
}

.material-card {
  padding: 16px;
  border-radius: 8px;
  border: 1px solid var(--border-color);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.material-card:hover {
  border-color: var(--primary-color);
  background-color: rgba(25, 118, 210, 0.02);
}

.material-card.selected {
  border-color: var(--primary-color);
  background-color: rgba(25, 118, 210, 0.05);
  box-shadow: 0 0 0 2px rgba(25, 118, 210, 0.2);
}

.material-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 2px;
}

.material-code {
  font-size: 12px;
  color: var(--text-secondary);
  margin-bottom: 8px;
}

.material-props {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
  color: var(--text-secondary);
}

.material-detail {
  padding-top: 16px;
  border-top: 1px solid var(--border-color);
}

.material-detail h4 {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 16px;
}

.detail-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
}

.detail-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.detail-label {
  font-size: 12px;
  color: var(--text-secondary);
}

.detail-value {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary);
}

.form-layout {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px 24px;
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

.range-inputs {
  display: flex;
  align-items: center;
  gap: 8px;
}

.range-inputs input {
  flex: 1;
  min-width: 0;
}

.range-inputs span {
  font-size: 14px;
  color: var(--text-secondary);
}

.toggle-wrapper {
  display: flex;
  align-items: center;
}

.toggle {
  width: 44px;
  height: 24px;
  border-radius: 12px;
  background-color: var(--border-color);
  cursor: pointer;
  position: relative;
  transition: background-color var(--transition-fast);
}

.toggle.active {
  background-color: var(--primary-color);
}

.toggle-knob {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background-color: white;
  position: absolute;
  top: 2px;
  left: 2px;
  transition: transform var(--transition-fast);
  box-shadow: var(--shadow-sm);
}

.toggle.active .toggle-knob {
  transform: translateX(20px);
}

.action-bar {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  padding: 8px 0;
}

.btn {
  padding: 10px 24px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 500;
  transition: all var(--transition-fast);
}

.btn.primary {
  background-color: var(--primary-color);
  color: white;
}

.btn.primary:hover {
  background-color: #1565c0;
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
</style>
