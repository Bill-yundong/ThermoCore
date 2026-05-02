<template>
  <div class="comparison-chart" ref="containerRef">
    <canvas ref="canvasRef" class="chart-canvas"></canvas>
    <div class="chart-legend">
      <div 
        v-for="(item, index) in comparisonData" 
        :key="item.id" 
        class="legend-item"
      >
        <span class="legend-color" :style="{ backgroundColor: getColor(index) }"></span>
        <span class="legend-label">{{ item.name || `模拟 ${index + 1}` }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted, nextTick } from 'vue'
import type { SimulationHistory } from '@/types'

interface Props {
  comparisonData: SimulationHistory[]
  chartType: 'temperature' | 'stress'
}

const props = defineProps<Props>()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const containerRef = ref<HTMLDivElement | null>(null)
const ctx = ref<CanvasRenderingContext2D | null>(null)

const colors = [
  '#3b82f6',
  '#ef4444',
  '#22c55e',
  '#f59e0b'
]

const getColor = (index: number): string => {
  return colors[index % colors.length]
}

const resizeCanvas = () => {
  if (!canvasRef.value || !containerRef.value) return
  
  const container = containerRef.value
  const canvas = canvasRef.value
  
  const dpr = window.devicePixelRatio || 1
  const width = container.clientWidth
  const height = container.clientHeight
  
  canvas.width = width * dpr
  canvas.height = height * dpr
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  
  if (ctx.value) {
    ctx.value.scale(dpr, dpr)
  }
}

const drawChart = () => {
  if (!ctx.value || !canvasRef.value || !containerRef.value) return
  
  const g = ctx.value
  const width = containerRef.value.clientWidth
  const height = containerRef.value.clientHeight
  
  g.clearRect(0, 0, width, height)
  
  const padding = { top: 40, right: 40, bottom: 50, left: 60 }
  const chartWidth = width - padding.left - padding.right
  const chartHeight = height - padding.top - padding.bottom
  
  if (chartWidth <= 0 || chartHeight <= 0) return
  
  const hasTimeSeries = props.comparisonData.some(item => 
    item.timeSeriesData && item.timeSeriesData.length > 1
  )
  
  if (!hasTimeSeries) {
    drawBarChart(g, width, height, padding)
  } else {
    drawLineChart(g, width, height, padding)
  }
}

const drawLineChart = (
  g: CanvasRenderingContext2D, 
  width: number, 
  height: number, 
  padding: { top: number; right: number; bottom: number; left: number }
) => {
  const chartWidth = width - padding.left - padding.right
  const chartHeight = height - padding.top - padding.bottom
  
  let maxTime = 0
  let maxValue = 0
  let minValue = Infinity
  
  const dataField = props.chartType === 'temperature' 
    ? 'maxTemperature' 
    : 'maxStress'
  
  for (const item of props.comparisonData) {
    if (!item.timeSeriesData || item.timeSeriesData.length === 0) continue
    
    maxTime = Math.max(maxTime, item.timeSeriesData[item.timeSeriesData.length - 1].time)
    
    for (const point of item.timeSeriesData) {
      const value = point[dataField as keyof typeof point] as number
      maxValue = Math.max(maxValue, value)
      minValue = Math.min(minValue, value)
    }
  }
  
  if (maxTime === 0) return
  
  maxValue = Math.ceil(maxValue * 1.1)
  minValue = Math.floor(minValue * 0.9)
  if (minValue === maxValue) {
    minValue -= 10
    maxValue += 10
  }
  
  drawGrid(g, padding, chartWidth, chartHeight)
  drawAxes(g, padding, chartWidth, chartHeight, maxTime, minValue, maxValue, height)
  
  for (let i = 0; i < props.comparisonData.length; i++) {
    const item = props.comparisonData[i]
    if (!item.timeSeriesData || item.timeSeriesData.length < 2) continue
    
    const color = getColor(i)
    
    g.beginPath()
    g.strokeStyle = color
    g.lineWidth = 2
    g.lineJoin = 'round'
    g.lineCap = 'round'
    
    for (let j = 0; j < item.timeSeriesData.length; j++) {
      const point = item.timeSeriesData[j]
      const x = padding.left + (point.time / maxTime) * chartWidth
      const value = point[dataField as keyof typeof point] as number
      const y = padding.top + chartHeight - ((value - minValue) / (maxValue - minValue)) * chartHeight
      
      if (j === 0) {
        g.moveTo(x, y)
      } else {
        g.lineTo(x, y)
      }
    }
    
    g.stroke()
    
    g.fillStyle = color
    for (let j = 0; j < item.timeSeriesData.length; j++) {
      const point = item.timeSeriesData[j]
      const x = padding.left + (point.time / maxTime) * chartWidth
      const value = point[dataField as keyof typeof point] as number
      const y = padding.top + chartHeight - ((value - minValue) / (maxValue - minValue)) * chartHeight
      
      g.beginPath()
      g.arc(x, y, 3, 0, Math.PI * 2)
      g.fill()
    }
  }
}

const drawBarChart = (
  g: CanvasRenderingContext2D, 
  width: number, 
  height: number, 
  padding: { top: number; right: number; bottom: number; left: number }
) => {
  const chartWidth = width - padding.left - padding.right
  const chartHeight = height - padding.top - padding.bottom
  
  const values = props.comparisonData.map(item => 
    props.chartType === 'temperature' ? item.maxTemperature : item.maxStress
  )
  
  let maxValue = Math.max(...values)
  let minValue = Math.min(...values)
  
  maxValue = Math.ceil(maxValue * 1.1)
  minValue = Math.floor(minValue * 0.9)
  if (minValue === maxValue) {
    minValue -= 10
    maxValue += 10
  }
  
  drawGrid(g, padding, chartWidth, chartHeight)
  drawAxes(g, padding, chartWidth, chartHeight, 1, minValue, maxValue, height)
  
  const barWidth = chartWidth / (values.length * 2)
  const barSpacing = barWidth / 2
  
  for (let i = 0; i < values.length; i++) {
    const value = values[i]
    const color = getColor(i)
    const x = padding.left + i * (barWidth + barSpacing) + barSpacing
    const barHeight = ((value - minValue) / (maxValue - minValue)) * chartHeight
    const y = padding.top + chartHeight - barHeight
    
    g.fillStyle = color
    g.fillRect(x, y, barWidth, barHeight)
    
    g.fillStyle = '#333'
    g.font = '12px sans-serif'
    g.textAlign = 'center'
    const label = props.comparisonData[i].name || `模拟 ${i + 1}`
    g.fillText(label.slice(0, 8), x + barWidth / 2, height - padding.bottom + 20)
    
    g.fillStyle = '#fff'
    g.font = 'bold 11px sans-serif'
    g.fillText(value.toFixed(1), x + barWidth / 2, y - 8)
  }
}

const drawGrid = (
  g: CanvasRenderingContext2D,
  padding: { top: number; right: number; bottom: number; left: number },
  chartWidth: number,
  chartHeight: number
) => {
  g.strokeStyle = 'rgba(0, 0, 0, 0.05)'
  g.lineWidth = 1
  
  const gridLines = 5
  for (let i = 0; i <= gridLines; i++) {
    const y = padding.top + (i / gridLines) * chartHeight
    g.beginPath()
    g.moveTo(padding.left, y)
    g.lineTo(padding.left + chartWidth, y)
    g.stroke()
  }
}

const drawAxes = (
  g: CanvasRenderingContext2D,
  padding: { top: number; right: number; bottom: number; left: number },
  chartWidth: number,
  chartHeight: number,
  maxTime: number,
  minValue: number,
  maxValue: number,
  height: number
) => {
  g.strokeStyle = '#999'
  g.lineWidth = 1
  
  g.beginPath()
  g.moveTo(padding.left, padding.top)
  g.lineTo(padding.left, padding.top + chartHeight)
  g.stroke()
  
  g.beginPath()
  g.moveTo(padding.left, padding.top + chartHeight)
  g.lineTo(padding.left + chartWidth, padding.top + chartHeight)
  g.stroke()
  
  g.fillStyle = '#666'
  g.font = '11px sans-serif'
  g.textAlign = 'right'
  
  const gridLines = 5
  for (let i = 0; i <= gridLines; i++) {
    const value = minValue + (maxValue - minValue) * (1 - i / gridLines)
    const y = padding.top + (i / gridLines) * chartHeight
    
    g.fillText(value.toFixed(0), padding.left - 8, y + 4)
    
    g.beginPath()
    g.strokeStyle = '#999'
    g.moveTo(padding.left - 5, y)
    g.lineTo(padding.left, y)
    g.stroke()
  }
  
  g.textAlign = 'center'
  const xLabels = 5
  for (let i = 0; i <= xLabels; i++) {
    const x = padding.left + (i / xLabels) * chartWidth
    const time = maxTime * (i / xLabels)
    
    g.fillText(time.toFixed(1) + 's', x, padding.top + chartHeight + 20)
    
    g.beginPath()
    g.strokeStyle = '#999'
    g.moveTo(x, padding.top + chartHeight)
    g.lineTo(x, padding.top + chartHeight + 5)
    g.stroke()
  }
  
  g.fillStyle = '#333'
  g.font = '12px sans-serif'
  g.textAlign = 'center'
  const yLabel = props.chartType === 'temperature' ? '温度 (°C)' : '应力 (MPa)'
  g.save()
  g.translate(20, padding.top + chartHeight / 2)
  g.rotate(-Math.PI / 2)
  g.fillText(yLabel, 0, 0)
  g.restore()
  
  g.fillText('时间 (秒)', padding.left + chartWidth / 2, height - 10)
  
  g.fillStyle = '#1a1a2e'
  g.font = 'bold 14px sans-serif'
  const title = props.chartType === 'temperature' ? '温度曲线对比' : '应力曲线对比'
  g.fillText(title, padding.left + chartWidth / 2, padding.top - 15)
}

watch(() => [props.comparisonData, props.chartType], () => {
  drawChart()
}, { deep: true })

onMounted(() => {
  nextTick(() => {
    if (canvasRef.value) {
      ctx.value = canvasRef.value.getContext('2d')
    }
    resizeCanvas()
    drawChart()
  })
  
  window.addEventListener('resize', () => {
    resizeCanvas()
    drawChart()
  })
})

onUnmounted(() => {
  window.removeEventListener('resize', () => {
    resizeCanvas()
    drawChart()
  })
})
</script>

<style scoped>
.comparison-chart {
  width: 100%;
  height: 100%;
  position: relative;
  background-color: #fafafa;
}

.chart-canvas {
  width: 100%;
  height: 100%;
  display: block;
}

.chart-legend {
  position: absolute;
  top: 16px;
  right: 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  background-color: rgba(255, 255, 255, 0.9);
  padding: 12px 16px;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 8px;
}

.legend-color {
  width: 16px;
  height: 16px;
  border-radius: 4px;
}

.legend-label {
  font-size: 13px;
  color: #333;
}
</style>
