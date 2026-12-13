'use server'

import { cookies } from 'next/headers'
import { cache } from 'react'
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'
import { randomUUID } from 'crypto'

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'https://cms.quizard.live'

// Keep storage credentials server-side and require explicit configuration.
let s3Client
function getS3Client() {
  if (s3Client) return s3Client
  const accessKeyId = process.env.MINIO_ACCESS_KEY
  const secretAccessKey = process.env.MINIO_SECRET_KEY
  if (!accessKeyId || !secretAccessKey) {
    throw new Error('MinIO upload is not configured on the application server.')
  }
  s3Client = new S3Client({
    endpoint: process.env.MINIO_ENDPOINT || 'https://s3.quizard.live',
    region: process.env.MINIO_REGION || 'us-east-1',
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: true, // Required for MinIO path-style bucket access
  })
  return s3Client
}

const BUCKET_NAME = process.env.MINIO_BUCKET_NAME || 'quizard-images'
const PUBLIC_URL = process.env.MINIO_PUBLIC_URL || 'https://s3.quizard.live'

/**
 * Generic unauthenticated GET request (server-side, cached).
 * @param {string} path - API path relative to BASE_URL (no leading slash)
 */
export const get = cache(async (path) => {
  try {
    const res = await fetch(`${BASE_URL}/${path}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      next: { revalidate: 30 },
    })
    if (!res.ok) return { error: `HTTP ${res.status}`, status: res.status }
    return await res.json()
  } catch (error) {
    console.error('GET Error:', error)
    return { error: 'Network error' }
  }
})

/**
 * Uncached GET for data that must reflect writes immediately, such as a live leaderboard.
 */
export const get_live = async (path) => {
  try {
    const res = await fetch(`${BASE_URL}/${path}`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
    })
    if (!res.ok) return { error: `HTTP ${res.status}`, status: res.status }
    return await res.json()
  } catch (error) {
    console.error('GET_LIVE Error:', error)
    return { error: 'Network error' }
  }
}

/**
 * Generic unauthenticated POST request (server-side).
 * @param {string} path - API path relative to BASE_URL
 * @param {object} data - JSON body
 */
export const post = async (path, data, extraHeaders = {}) => {
  try {
    const res = await fetch(`${BASE_URL}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...extraHeaders },
      body: JSON.stringify(data),
    })
    const json = await res.json().catch(() => null)
    if (!res.ok) {
      return {
        error: json?.error || json?.message || `HTTP ${res.status}`,
        status: res.status,
        ...(json && typeof json === 'object' ? json : {}),
      }
    }
    return json || {}
  } catch (error) {
    console.error('POST Error:', error)
    return { error: 'Network error' }
  }
}

/**
 * Authenticated GET request — reads auth_token from cookie.
 * @param {string} path - API path relative to BASE_URL
 */
export const get_with_token = cache(async (path) => {
  const co = await cookies()
  const token = co.get('auth_token')
  if (!token) return { error: 'Unauthorized', status: 401 }

  try {
    const res = await fetch(`${BASE_URL}/${path}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Token ${token.value}`,
      },
      signal: AbortSignal.timeout(15000),
      // Subscription/profile state changes from bKash webhooks. Do not serve a
      // previously cached entitlement after a user unsubscribes.
      cache: 'no-store',
    })
    if (!res.ok) return { error: `HTTP ${res.status}`, status: res.status }
    return await res.json()
  } catch (error) {
    console.error('GET_TOKEN Error:', error)
    return { error: 'Network error' }
  }
})

/**
 * Authenticated POST request — reads auth_token from cookie.
 * @param {string} path - API path relative to BASE_URL
 * @param {object} data - JSON body
 */
export const post_with_token = async (path, data) => {
  const co = await cookies()
  const token = co.get('auth_token')
  if (!token) return { error: 'Unauthorized', status: 401 }

  try {
    const res = await fetch(`${BASE_URL}/${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Token ${token.value}`,
      },
      body: JSON.stringify(data),
    })
    if (!res.ok) return { error: `HTTP ${res.status}`, status: res.status }
    return await res.json()
  } catch (error) {
    console.error('POST_TOKEN Error:', error)
    return { error: 'Network error' }
  }
}

/**
 * Reads the auth token from cookie (for checking auth state server-side).
 * @returns {string|null}
 */
export async function getAuthToken() {
  const co = await cookies()
  const token = co.get('auth_token')
  return token?.value || null
}

/**
 * Server Action: Uploads an image to MinIO S3 Object Storage.
 *
 * Supports:
 *  - FormData with a 'file', 'image', or 'avatar_img' field
 *  - A File / Blob object directly
 *
 * @param {FormData|File} fileOrFormData
 * @param {string} [folder='images'] - Subdirectory inside the bucket (e.g., 'avatars', 'banners')
 * @returns {Promise<{ success: boolean, url?: string, key?: string, filename?: string, size?: number, error?: string }>}
 */
export async function uploadImage(fileOrFormData, folder = 'images') {
  try {
    let file = null

    if (fileOrFormData instanceof FormData) {
      file = fileOrFormData.get('file') || fileOrFormData.get('image') || fileOrFormData.get('avatar_img')
    } else if (fileOrFormData && typeof fileOrFormData.arrayBuffer === 'function') {
      file = fileOrFormData
    }

    if (!file || typeof file.arrayBuffer !== 'function') {
      return { success: false, error: 'No valid file provided for upload.' }
    }

    // Validate MIME types (standard web image formats)
    const validMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml', 'image/avif']
    const contentType = file.type || 'application/octet-stream'
    if (!validMimeTypes.includes(contentType)) {
      return {
        success: false,
        error: `Unsupported file format (${contentType}). Allowed: JPG, PNG, WebP, GIF, SVG, AVIF.`,
      }
    }

    // Validate size limit (5MB)
    const MAX_SIZE_BYTES = 5 * 1024 * 1024
    if (file.size > MAX_SIZE_BYTES) {
      return { success: false, error: 'File size exceeds 5MB limit.' }
    }

    // Read bytes
    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    // Generate unique object key
    const originalName = file.name || 'upload.webp'
    const extension = originalName.includes('.') ? originalName.split('.').pop().toLowerCase() : 'webp'
    const uniqueId = randomUUID().replace(/-/g, '').slice(0, 12)
    const timestamp = Date.now()
    const cleanFolder = folder.replace(/^\/+|\/+$/g, '')
    const objectKey = cleanFolder
      ? `${cleanFolder}/${timestamp}-${uniqueId}.${extension}`
      : `${timestamp}-${uniqueId}.${extension}`

    // Upload to MinIO bucket
    await getS3Client().send(
      new PutObjectCommand({
        Bucket: BUCKET_NAME,
        Key: objectKey,
        Body: buffer,
        ContentType: contentType,
        ContentLength: buffer.length,
        CacheControl: 'public, max-age=31536000, immutable',
      })
    )

    const publicUrl = `${PUBLIC_URL.replace(/\/+$/, '')}/${BUCKET_NAME}/${objectKey}`

    return {
      success: true,
      url: publicUrl,
      key: objectKey,
      filename: originalName,
      size: buffer.length,
      contentType,
    }
  } catch (error) {
    console.error('[MinIO] Upload error in Server Action:', error)
    return {
      success: false,
      error: error.message || 'Failed to upload image to object storage.',
    }
  }
}

/**
 * Server Action: Deletes an image from MinIO S3 Object Storage.
 *
 * @param {string} objectKey - Key/path of the object inside the bucket
 * @returns {Promise<{ success: boolean, error?: string }>}
 */
export async function deleteImage(objectKey) {
  try {
    if (!objectKey) {
      return { success: false, error: 'Object key is required.' }
    }

    await getS3Client().send(
      new DeleteObjectCommand({
        Bucket: BUCKET_NAME,
        Key: objectKey,
      })
    )

    return { success: true }
  } catch (error) {
    console.error('[MinIO] Delete error in Server Action:', error)
    return { success: false, error: error.message || 'Failed to delete image.' }
  }
}
