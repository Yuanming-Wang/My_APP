import type { DraftMedia } from '../types'
import { IS_SITES } from './config'
import { sitesUpload, uploadApi } from './api'
import { createThumbnail } from './image'
import { MAX_AUDIO_SIZE_MB } from './constants'

export interface UploadedMedia {
  url: string
  thumbnail: string
  audioUrl: string
}

function assertAudioSize(file: File) {
  if (file.size > MAX_AUDIO_SIZE_MB * 1024 * 1024) {
    throw new Error(`录音文件超过 ${MAX_AUDIO_SIZE_MB} MB，请重新录制。`)
  }
}

/** 上传主媒体（照片或视频）及其缩略图 */
async function uploadMainMedia(media: DraftMedia): Promise<{ url: string; thumbnail: string }> {
  if (!media.file) {
    throw new Error(media.type === 'video' ? '视频文件已失效，请重新选择。' : '照片文件已失效，请重新选择。')
  }

  if (IS_SITES) {
    if (media.type === 'video') {
      const video = await sitesUpload.video(media.file)
      const thumbnail = media.thumbnailFile ? (await sitesUpload.image(media.thumbnailFile)).url : ''
      return { url: video.url, thumbnail }
    }
    // Edge 运行时没有 Sharp，缩略图在浏览器里生成后一起直传
    const thumbnailFile = await createThumbnail(media.file)
    const image = await sitesUpload.image(media.file, thumbnailFile)
    return { url: image.url, thumbnail: image.thumbnail }
  }

  if (media.type === 'video') {
    const video = await uploadApi.video(media.file)
    const thumbnail = media.thumbnailFile ? (await uploadApi.single(media.thumbnailFile)).data.url : ''
    return { url: video.data.url, thumbnail }
  }

  const image = await uploadApi.single(media.file)
  return { url: image.data.url, thumbnail: image.data.thumbnail }
}

/**
 * 上传一份草稿媒体，返回书页要用的地址。
 * 本地 Express 走 multipart；Sites 走签名直传 + 浏览器端缩略图。
 */
export async function uploadDraftMedia(media: DraftMedia): Promise<UploadedMedia> {
  const { url, thumbnail } = await uploadMainMedia(media)

  let audioUrl = ''
  if (media.audioFile) {
    assertAudioSize(media.audioFile)
    audioUrl = IS_SITES
      ? (await sitesUpload.audio(media.audioFile)).url
      : (await uploadApi.audio(media.audioFile)).data.url
  }

  return { url, thumbnail, audioUrl }
}
