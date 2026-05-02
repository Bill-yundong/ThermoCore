import { openDB, type IDBPDatabase } from 'idb'
import type { SimulationHistory, ComparisonTask } from '@/types'

const DB_NAME = 'ThermoCoreDB'
const DB_VERSION = 1

const HISTORY_STORE = 'simulationHistory'
const COMPARISON_STORE = 'comparisonTasks'

interface ThermoCoreDB {
  simulationHistory: SimulationHistory[]
  comparisonTasks: ComparisonTask[]
}

class SimulationHistoryDB {
  private db: IDBPDatabase<ThermoCoreDB> | null = null

  async init(): Promise<IDBPDatabase<ThermoCoreDB>> {
    if (this.db) return this.db

    this.db = await openDB<ThermoCoreDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(HISTORY_STORE)) {
          const historyStore = db.createObjectStore(HISTORY_STORE, {
            keyPath: 'id'
          })
          historyStore.createIndex('createdAt', 'createdAt', { unique: false })
        }

        if (!db.objectStoreNames.contains(COMPARISON_STORE)) {
          const comparisonStore = db.createObjectStore(COMPARISON_STORE, {
            keyPath: 'id'
          })
          comparisonStore.createIndex('createdAt', 'createdAt', { unique: false })
        }
      }
    })

    return this.db
  }

  async save(history: SimulationHistory): Promise<void> {
    const db = await this.init()
    await db.put(HISTORY_STORE, history)
  }

  async getById(id: string): Promise<SimulationHistory | undefined> {
    const db = await this.init()
    return await db.get(HISTORY_STORE, id)
  }

  async getAll(): Promise<SimulationHistory[]> {
    const db = await this.init()
    const results = await db.getAll(HISTORY_STORE)
    return results.sort((a, b) => 
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
  }

  async delete(id: string): Promise<void> {
    const db = await this.init()
    await db.delete(HISTORY_STORE, id)
  }

  async clear(): Promise<void> {
    const db = await this.init()
    await db.clear(HISTORY_STORE)
  }

  async count(): Promise<number> {
    const db = await this.init()
    return await db.count(HISTORY_STORE)
  }
}

class ComparisonTaskDB {
  private db: IDBPDatabase<ThermoCoreDB> | null = null

  async init(): Promise<IDBPDatabase<ThermoCoreDB>> {
    if (this.db) return this.db

    this.db = await openDB<ThermoCoreDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(COMPARISON_STORE)) {
          const comparisonStore = db.createObjectStore(COMPARISON_STORE, {
            keyPath: 'id'
          })
          comparisonStore.createIndex('createdAt', 'createdAt', { unique: false })
        }
      }
    })

    return this.db
  }

  async save(task: ComparisonTask): Promise<void> {
    const db = await this.init()
    await db.put(COMPARISON_STORE, task)
  }

  async getById(id: string): Promise<ComparisonTask | undefined> {
    const db = await this.init()
    return await db.get(COMPARISON_STORE, id)
  }

  async getAll(): Promise<ComparisonTask[]> {
    const db = await this.init()
    const results = await db.getAll(COMPARISON_STORE)
    return results.sort((a, b) => 
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
  }

  async delete(id: string): Promise<void> {
    const db = await this.init()
    await db.delete(COMPARISON_STORE, id)
  }

  async clear(): Promise<void> {
    const db = await this.init()
    await db.clear(COMPARISON_STORE)
  }
}

export const simulationHistoryDB = new SimulationHistoryDB()
export const comparisonTaskDB = new ComparisonTaskDB()

export async function checkIndexedDBSupport(): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      if (!('indexedDB' in window)) {
        resolve(false)
        return
      }
      
      const testDB = indexedDB.open('test-db-check', 1)
      testDB.onsuccess = () => {
        testDB.result.close()
        indexedDB.deleteDatabase('test-db-check')
        resolve(true)
      }
      testDB.onerror = () => {
        resolve(false)
      }
    } catch {
      resolve(false)
    }
  })
}

export async function exportHistory(): Promise<string> {
  const histories = await simulationHistoryDB.getAll()
  return JSON.stringify(histories, null, 2)
}

export async function importHistory(jsonString: string): Promise<number> {
  try {
    const histories = JSON.parse(jsonString) as SimulationHistory[]
    let count = 0
    
    for (const history of histories) {
      if (history.id && history.createdAt) {
        await simulationHistoryDB.save(history)
        count++
      }
    }
    
    return count
  } catch (error) {
    console.error('Import failed:', error)
    return 0
  }
}
