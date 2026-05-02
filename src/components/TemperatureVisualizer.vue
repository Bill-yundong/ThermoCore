<template>
  <div class="temperature-visualizer" ref="containerRef">
    <canvas ref="canvasRef" class="visualizer-canvas"></canvas>
    <div class="color-scale" v-if="showLegend">
      <div class="scale-gradient" :style="gradientStyle"></div>
      <div class="scale-labels">
        <span>{{ minValue.toFixed(1) }}{{ unit }}</span>
        <span>{{ ((maxValue + minValue) / 2).toFixed(1) }}{{ unit }}</span>
        <span>{{ maxValue.toFixed(1) }}{{ unit }}</span>
      </div>
    </div>
    <div class="info-overlay" v-if="hoverInfo">
      <div class="info-title">位置: ({{ hoverInfo.x }}, {{ hoverInfo.y }})</div>
      <div class="info-value">
        {{ viewMode === 'temperature' ? '温度' : '应力' }}: 
        <span :class="getValueClass(hoverInfo.value)">
          {{ hoverInfo.value.toFixed(2) }}{{ unit }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, computed, onMounted, onUnmounted, nextTick } from 'vue'
import type { TemperatureField, StressField, ViewMode, ColorScheme } from '@/types'

interface Props {
  temperatureField?: TemperatureField | null
  stressField?: StressField | null
  viewMode?: ViewMode
  isSimulating?: boolean
  colorScheme?: ColorScheme
  showLegend?: boolean
  minTemp?: number
  maxTemp?: number
  minStress?: number
  maxStress?: number
}

const props = withDefaults(defineProps<Props>(), {
  temperatureField: null,
  stressField: null,
  viewMode: 'temperature',
  isSimulating: false,
  colorScheme: 'jet',
  showLegend: true,
  minTemp: 20,
  maxTemp: 300,
  minStress: 0,
  maxStress: 200
})

const canvasRef = ref<HTMLCanvasElement | null>(null)
const containerRef = ref<HTMLDivElement | null>(null)
const gl = ref<WebGLRenderingContext | null>(null)
const hoverInfo = ref<{ x: number; y: number; value: number } | null>(null)
const animationFrameId = ref<number>(0)

const program = ref<WebGLProgram | null>(null)
const positionBuffer = ref<WebGLBuffer | null>(null)
const texture = ref<WebGLTexture | null>(null)
const colorMapTexture = ref<WebGLTexture | null>(null)

const minValue = computed(() => {
  if (props.viewMode === 'temperature') {
    return props.temperatureField?.minValue ?? props.minTemp
  }
  return props.stressField?.minStress ?? props.minStress
})

const maxValue = computed(() => {
  if (props.viewMode === 'temperature') {
    return props.temperatureField?.maxValue ?? props.maxTemp
  }
  return props.stressField?.maxStress ?? props.maxStress
})

const unit = computed(() => props.viewMode === 'temperature' ? '°C' : ' MPa')

const getValueClass = (value: number) => {
  const range = maxValue.value - minValue.value
  if (range === 0) return ''
  const normalized = (value - minValue.value) / range
  if (normalized > 0.7) return 'high'
  if (normalized > 0.3) return 'medium'
  return 'low'
}

const gradientStyle = computed(() => {
  const colors = getColorMapColors(props.colorScheme)
  const stops = colors.map((color, i) => {
    const percent = (i / (colors.length - 1)) * 100
    return `rgb(${color.r}, ${color.g}, ${color.b}) ${percent}%`
  })
  return {
    background: `linear-gradient(to top, ${stops.join(', ')})`
  }
})

const getColorMapColors = (scheme: ColorScheme) => {
  const maps: Record<ColorScheme, Array<{ r: number; g: number; b: number }>> = {
    jet: [
      { r: 0, g: 0, b: 128 },
      { r: 0, g: 0, b: 255 },
      { r: 0, g: 255, b: 255 },
      { r: 0, g: 255, b: 0 },
      { r: 255, g: 255, b: 0 },
      { r: 255, g: 0, b: 0 },
      { r: 128, g: 0, b: 0 }
    ],
    hot: [
      { r: 0, g: 0, b: 0 },
      { r: 128, g: 0, b: 0 },
      { r: 255, g: 0, b: 0 },
      { r: 255, g: 128, b: 0 },
      { r: 255, g: 255, b: 0 },
      { r: 255, g: 255, b: 128 },
      { r: 255, g: 255, b: 255 }
    ],
    cool: [
      { r: 0, g: 255, b: 255 },
      { r: 0, g: 191, b: 255 },
      { r: 0, g: 128, b: 255 },
      { r: 0, g: 64, b: 255 },
      { r: 64, g: 0, b: 255 },
      { r: 128, g: 0, b: 255 },
      { r: 191, g: 0, b: 255 }
    ],
    viridis: [
      { r: 68, g: 1, b: 84 },
      { r: 72, g: 40, b: 120 },
      { r: 62, g: 74, b: 137 },
      { r: 49, g: 104, b: 142 },
      { r: 38, g: 130, b: 142 },
      { r: 31, g: 158, b: 137 },
      { r: 53, g: 183, b: 121 },
      { r: 109, g: 205, b: 89 },
      { r: 180, g: 222, b: 44 },
      { r: 253, g: 231, b: 37 }
    ],
    magma: [
      { r: 0, g: 0, b: 4 },
      { r: 40, g: 0, b: 41 },
      { r: 88, g: 5, b: 75 },
      { r: 133, g: 27, b: 95 },
      { r: 176, g: 52, b: 105 },
      { r: 217, g: 82, b: 107 },
      { r: 247, g: 121, b: 107 },
      { r: 253, g: 167, b: 132 },
      { r: 254, g: 216, b: 185 },
      { r: 252, g: 253, b: 191 }
    ]
  }
  return maps[scheme] || maps.jet
}

const createColorMapTexture = (gl: WebGLRenderingContext, scheme: ColorScheme): WebGLTexture => {
  const colors = getColorMapColors(scheme)
  const data = new Uint8Array(colors.length * 4)
  
  for (let i = 0; i < colors.length; i++) {
    const idx = i * 4
    data[idx] = colors[i].r
    data[idx + 1] = colors[i].g
    data[idx + 2] = colors[i].b
    data[idx + 3] = 255
  }
  
  const texture = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, colors.length, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, data)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  
  return texture
}

const initWebGL = () => {
  if (!canvasRef.value) return
  
  const canvas = canvasRef.value
  const ctx = canvas.getContext('webgl', { 
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true
  })
  
  if (!ctx) {
    console.warn('WebGL not supported, falling back to 2D canvas')
    return
  }
  
  gl.value = ctx
  
  const vsSource = `
    attribute vec2 aPosition;
    attribute vec2 aTexCoord;
    varying vec2 vTexCoord;
    
    void main() {
      gl_Position = vec4(aPosition, 0.0, 1.0);
      vTexCoord = aTexCoord;
    }
  `
  
  const fsSource = `
    precision highp float;
    
    uniform sampler2D uDataTexture;
    uniform sampler2D uColorMap;
    uniform float uMinValue;
    uniform float uMaxValue;
    uniform bool uIsTemperature;
    
    varying vec2 vTexCoord;
    
    void main() {
      float value = texture2D(uDataTexture, vTexCoord).r;
      
      float normalized = (value - uMinValue) / max(uMaxValue - uMinValue, 0.001);
      normalized = clamp(normalized, 0.0, 1.0);
      
      vec4 color = texture2D(uColorMap, vec2(normalized, 0.5));
      
      gl_FragColor = color;
    }
  `
  
  const vs = createShader(gl.value, gl.value.VERTEX_SHADER, vsSource)
  const fs = createShader(gl.value, gl.value.FRAGMENT_SHADER, fsSource)
  
  if (!vs || !fs) return
  
  program.value = createProgram(gl.value, vs, fs)
  if (!program.value) return
  
  const positions = new Float32Array([
    -1, -1,  0, 1,
     1, -1,  1, 1,
    -1,  1,  0, 0,
     1,  1,  1, 0
  ])
  
  positionBuffer.value = gl.value.createBuffer()
  gl.value.bindBuffer(gl.value.ARRAY_BUFFER, positionBuffer.value)
  gl.value.bufferData(gl.value.ARRAY_BUFFER, positions, gl.value.STATIC_DRAW)
  
  colorMapTexture.value = createColorMapTexture(gl.value, props.colorScheme)
  texture.value = gl.value.createTexture()
  
  gl.value.bindTexture(gl.value.TEXTURE_2D, texture.value)
  gl.value.texParameteri(gl.value.TEXTURE_2D, gl.value.TEXTURE_WRAP_S, gl.value.CLAMP_TO_EDGE)
  gl.value.texParameteri(gl.value.TEXTURE_2D, gl.value.TEXTURE_WRAP_T, gl.value.CLAMP_TO_EDGE)
  gl.value.texParameteri(gl.value.TEXTURE_2D, gl.value.TEXTURE_MIN_FILTER, gl.value.LINEAR)
  gl.value.texParameteri(gl.value.TEXTURE_2D, gl.value.TEXTURE_MAG_FILTER, gl.value.LINEAR)
}

const createShader = (gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null => {
  const shader = gl.createShader(type)
  if (!shader) return null
  
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('Shader compile error:', gl.getShaderInfoLog(shader))
    gl.deleteShader(shader)
    return null
  }
  
  return shader
}

const createProgram = (gl: WebGLRenderingContext, vs: WebGLShader, fs: WebGLShader): WebGLProgram | null => {
  const program = gl.createProgram()
  if (!program) return null
  
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('Program link error:', gl.getProgramInfoLog(program))
    return null
  }
  
  return program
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
  
  if (gl.value) {
    gl.value.viewport(0, 0, canvas.width, canvas.height)
  }
}

const render = () => {
  if (!gl.value || !program.value) return
  
  const g = gl.value
  g.clearColor(0.1, 0.1, 0.12, 1.0)
  g.clear(g.COLOR_BUFFER_BIT)
  
  const fieldData = getFieldData()
  if (!fieldData || fieldData.data.length === 0) return
  
  g.useProgram(program.value)
  
  const posLoc = g.getAttribLocation(program.value, 'aPosition')
  const texLoc = g.getAttribLocation(program.value, 'aTexCoord')
  const dataTexLoc = g.getUniformLocation(program.value, 'uDataTexture')
  const colorMapLoc = g.getUniformLocation(program.value, 'uColorMap')
  const minLoc = g.getUniformLocation(program.value, 'uMinValue')
  const maxLoc = g.getUniformLocation(program.value, 'uMaxValue')
  const isTempLoc = g.getUniformLocation(program.value, 'uIsTemperature')
  
  g.bindBuffer(g.ARRAY_BUFFER, positionBuffer.value!)
  g.enableVertexAttribArray(posLoc)
  g.vertexAttribPointer(posLoc, 2, g.FLOAT, false, 16, 0)
  g.enableVertexAttribArray(texLoc)
  g.vertexAttribPointer(texLoc, 2, g.FLOAT, false, 16, 8)
  
  const data = fieldData.data
  const width = fieldData.width
  const height = fieldData.height
  
  const pixelData = new Uint8Array(width * height * 4)
  for (let i = 0; i < data.length; i++) {
    const idx = i * 4
    const value = data[i]
    const clamped = Math.max(0, Math.min(255, Math.floor((value / 1000) * 255)))
    pixelData[idx] = clamped
    pixelData[idx + 1] = clamped
    pixelData[idx + 2] = clamped
    pixelData[idx + 3] = 255
  }
  
  g.activeTexture(g.TEXTURE0)
  g.bindTexture(g.TEXTURE_2D, texture.value!)
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, width, height, 0, g.RGBA, g.UNSIGNED_BYTE, pixelData)
  g.uniform1i(dataTexLoc, 0)
  
  g.activeTexture(g.TEXTURE1)
  g.bindTexture(g.TEXTURE_2D, colorMapTexture.value!)
  g.uniform1i(colorMapLoc, 1)
  
  g.uniform1f(minLoc, minValue.value)
  g.uniform1f(maxLoc, maxValue.value)
  g.uniform1i(isTempLoc, props.viewMode === 'temperature' ? 1 : 0)
  
  g.drawArrays(g.TRIANGLE_STRIP, 0, 4)
}

const getFieldData = (): { data: Float32Array; width: number; height: number } | null => {
  if (props.viewMode === 'temperature') {
    if (!props.temperatureField) return null
    return {
      data: props.temperatureField.data,
      width: props.temperatureField.width,
      height: props.temperatureField.height
    }
  } else {
    if (!props.stressField) return null
    return {
      data: props.stressField.vonMises,
      width: props.stressField.width,
      height: props.stressField.height
    }
  }
}

const handleMouseMove = (event: MouseEvent) => {
  if (!canvasRef.value) return
  
  const rect = canvasRef.value.getBoundingClientRect()
  const x = event.clientX - rect.left
  const y = event.clientY - rect.top
  
  const fieldData = getFieldData()
  if (!fieldData) {
    hoverInfo.value = null
    return
  }
  
  const pixelX = Math.floor((x / rect.width) * fieldData.width)
  const pixelY = Math.floor((1 - y / rect.height) * fieldData.height)
  
  if (pixelX >= 0 && pixelX < fieldData.width && pixelY >= 0 && pixelY < fieldData.height) {
    const idx = pixelY * fieldData.width + pixelX
    hoverInfo.value = {
      x: pixelX,
      y: pixelY,
      value: fieldData.data[idx]
    }
  } else {
    hoverInfo.value = null
  }
}

const handleMouseLeave = () => {
  hoverInfo.value = null
}

const animate = () => {
  if (props.isSimulating) {
    render()
  }
  animationFrameId.value = requestAnimationFrame(animate)
}

watch(() => [props.temperatureField, props.stressField, props.viewMode], () => {
  render()
}, { deep: true })

watch(() => props.colorScheme, (newScheme) => {
  if (gl.value && newScheme) {
    if (colorMapTexture.value) {
      gl.value.deleteTexture(colorMapTexture.value)
    }
    colorMapTexture.value = createColorMapTexture(gl.value, newScheme)
    render()
  }
})

watch(() => props.isSimulating, (isSimulating) => {
  if (isSimulating) {
    animate()
  }
})

onMounted(() => {
  nextTick(() => {
    initWebGL()
    resizeCanvas()
    render()
    animate()
  })
  
  window.addEventListener('resize', resizeCanvas)
  canvasRef.value?.addEventListener('mousemove', handleMouseMove)
  canvasRef.value?.addEventListener('mouseleave', handleMouseLeave)
})

onUnmounted(() => {
  window.removeEventListener('resize', resizeCanvas)
  canvasRef.value?.removeEventListener('mousemove', handleMouseMove)
  canvasRef.value?.removeEventListener('mouseleave', handleMouseLeave)
  
  if (animationFrameId.value) {
    cancelAnimationFrame(animationFrameId.value)
  }
  
  if (gl.value) {
    if (program.value) gl.value.deleteProgram(program.value)
    if (positionBuffer.value) gl.value.deleteBuffer(positionBuffer.value)
    if (texture.value) gl.value.deleteTexture(texture.value)
    if (colorMapTexture.value) gl.value.deleteTexture(colorMapTexture.value)
  }
})
</script>

<style scoped>
.temperature-visualizer {
  width: 100%;
  height: 100%;
  position: relative;
  background-color: #1a1a1e;
  overflow: hidden;
}

.visualizer-canvas {
  width: 100%;
  height: 100%;
  display: block;
}

.color-scale {
  position: absolute;
  right: 16px;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.scale-gradient {
  width: 20px;
  height: 180px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.2);
}

.scale-labels {
  display: flex;
  flex-direction: column;
  gap: 32px;
  position: absolute;
  right: 28px;
  top: 0;
  height: 180px;
  justify-content: space-between;
  padding: 4px 0;
}

.scale-labels span {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.8);
  white-space: nowrap;
}

.info-overlay {
  position: absolute;
  left: 16px;
  top: 16px;
  background-color: rgba(0, 0, 0, 0.8);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 8px;
  padding: 12px 16px;
  color: white;
  font-size: 13px;
}

.info-title {
  font-weight: 500;
  margin-bottom: 6px;
  color: rgba(255, 255, 255, 0.7);
}

.info-value {
  display: flex;
  align-items: center;
  gap: 4px;
}

.high {
  color: #ef4444;
  font-weight: 600;
}

.medium {
  color: #f59e0b;
  font-weight: 600;
}

.low {
  color: #22c55e;
  font-weight: 600;
}
</style>
