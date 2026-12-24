/**
 * 错题图片的本地存储（IndexedDB）。
 *
 * 图片体积较大，不再随学习数据一起写入 localStorage（通常只有 5MB 上限），
 * 而是按错题 id 单独存放在 IndexedDB 里；localStorage 只保存文字数据。
 */

const DB_NAME = 'shijie-learning-images'
const STORE_NAME = 'images'
const DB_VERSION = 1

let dbPromise: Promise<IDBDatabase> | null = null

function openDB(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('当前浏览器不支持本地图片存储'))
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME)
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error ?? new Error('无法打开本地图片存储'))
    }).catch((error) => {
      dbPromise = null
      throw error
    })
  }
  return dbPromise
}

/** 保存一张错题图片（覆盖同 id 的旧图） */
export async function saveImage(id: string, dataUrl: string): Promise<void> {
  const db = await openDB()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(dataUrl, id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('保存图片失败'))
    tx.onabort = () => reject(tx.error ?? new Error('保存图片失败'))
  })
}

/** 删除若干张错题图片 */
export async function removeImages(ids: string[]): Promise<void> {
  if (!ids.length) return
  const db = await openDB()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    const store = tx.objectStore(STORE_NAME)
    for (const id of ids) store.delete(id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('删除图片失败'))
    tx.onabort = () => reject(tx.error ?? new Error('删除图片失败'))
  })
}

/** 读取全部错题图片，返回 id -> dataUrl */
export async function getAllImages(): Promise<Record<string, string>> {
  const db = await openDB()
  return new Promise<Record<string, string>>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const request = tx.objectStore(STORE_NAME).openCursor()
    const result: Record<string, string> = {}
    request.onsuccess = () => {
      const cursor = request.result
      if (cursor) {
        result[String(cursor.key)] = String(cursor.value)
        cursor.continue()
      } else {
        resolve(result)
      }
    }
    request.onerror = () => reject(request.error ?? new Error('读取图片失败'))
  })
}

/** 清空全部错题图片 */
export async function clearImages(): Promise<void> {
  const db = await openDB()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).clear()
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('清空图片失败'))
    tx.onabort = () => reject(tx.error ?? new Error('清空图片失败'))
  })
}
