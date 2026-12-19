import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, requestBlob } from './client'
import { useApiScope } from './scope'

export interface AttachmentMeta {
  id: string
  name: string
  mime: string
  bytes: number
}

export const NOTICE_CATEGORIES = ['General', 'Holiday', 'Exams', 'Fees', 'Event', 'Timetable', 'Admissions', 'Urgent'] as const
export type NoticeAudience = 'all' | 'staff' | 'students'
export const AUDIENCE_NAME: Record<NoticeAudience, string> = { all: 'Whole school', staff: 'Staff only', students: 'Students and parents' }

export interface Notice {
  id: string
  title: string
  body: string
  category: string
  audience: NoticeAudience
  classIds: string[]
  audienceLabel: string
  publishOn: string
  expiresOn: string | null
  pinned: boolean
  status: 'Scheduled' | 'Live' | 'Expired'
  attachments: AttachmentMeta[]
  createdByName: string
  createdAt: string
  read: boolean
  reads: number
  readers: number | null
  sentBy: string[]
  canEdit: boolean
}

export interface NoticeInput {
  title: string
  body: string
  category: string
  audience: NoticeAudience
  classIds: string[]
  publishOn: string
  expiresOn: string | null
  pinned: boolean
  attachmentIds: string[]
}

export type Channel = 'SMS' | 'WhatsApp'
export type Audience =
  | { type: 'students'; classes: Array<{ classId: string; section: string | null }> }
  | { type: 'absent'; date: string }
  | { type: 'selected'; studentIds: string[] }
  | { type: 'staff' }

export interface SendInput {
  channel: Channel
  audience: Audience
  body: string
  noticeId?: string
}

export interface Preview {
  audienceLabel: string
  total: number
  sample: Array<{ toName: string; mobile: string; body: string }>
  sms: { unicode: boolean; length: number; parts: number }
  provider: 'none' | 'webhook'
  tooMany: boolean
}

export interface Batch {
  id: string
  channel: Channel
  audienceLabel: string
  body: string
  noticeId: string | null
  total: number
  sent: number
  failed: number
  notSent: number
  provider: 'none' | 'webhook'
  createdByName: string
  createdAt: string
}

export interface BatchDetail extends Batch {
  messages: Array<{ id: string; toName: string; mobile: string; body: string; status: 'Sent' | 'Failed' | 'Not sent'; error: string | null }>
}

export interface MessagingSettings {
  provider: 'none' | 'webhook'
  webhookUrl: string | null
  hasSecret: boolean
  smsSender: string | null
  smsEnabled: boolean
  whatsappEnabled: boolean
  canEdit: boolean
}

export function useNotices(view: 'board' | 'all', on = true) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'notices', view],
    queryFn: () => api.get<{ canPost: boolean; unread?: number; items: Notice[] }>('/notices', { view }),
    enabled: enabled && on,
    retry: false,
  })
}

export function useMessagingSettings(on = true) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'messaging', 'settings'], queryFn: () => api.get<MessagingSettings>('/messaging/settings'), enabled: enabled && on, retry: false })
}

export function useBatches(channel: Channel) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'messaging', 'batches', channel], queryFn: () => api.get<Batch[]>('/messages', { channel }), enabled, retry: false })
}

export function useBatch(id: string | null) {
  const { scope, enabled } = useApiScope()
  return useQuery({ queryKey: [...scope, 'messaging', 'batch', id], queryFn: () => api.get<BatchDetail>(`/messages/${id}`), enabled: enabled && !!id })
}

export function usePreview(input: SendInput | null) {
  const { scope, enabled } = useApiScope()
  return useQuery({
    queryKey: [...scope, 'messaging', 'preview', input],
    queryFn: () => api.post<Preview>('/messages/preview', input),
    enabled: enabled && !!input && !!input.body.trim(),
    retry: false,
    staleTime: 15_000,
  })
}

export function useCommunicationMutations() {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const done = () => {
    void qc.invalidateQueries({ queryKey: [...scope, 'notices'] })
    void qc.invalidateQueries({ queryKey: [...scope, 'messaging'] })
  }
  return {
    saveNotice: useMutation({ mutationFn: ({ id, ...b }: NoticeInput & { id?: string }) => (id ? api.put<Notice>(`/notices/${id}`, b) : api.post<Notice>('/notices', b)), onSuccess: done }),
    removeNotice: useMutation({ mutationFn: (id: string) => api.delete(`/notices/${id}`), onSuccess: done }),
    openNotice: useMutation({ mutationFn: (id: string) => api.get<Notice>(`/notices/${id}`), onSuccess: done }),
    send: useMutation({ mutationFn: (b: SendInput) => api.post<BatchDetail>('/messages', b), onSuccess: done }),
    retry: useMutation({ mutationFn: (id: string) => api.post<BatchDetail>(`/messages/${id}/retry`), onSuccess: done }),
    saveSettings: useMutation({
      mutationFn: (b: Omit<MessagingSettings, 'hasSecret' | 'canEdit'> & { webhookSecret?: string | null }) => api.put<MessagingSettings>('/messaging/settings', b),
      onSuccess: done,
    }),
    test: useMutation({ mutationFn: (b: { channel: Channel; mobile: string }) => api.post<{ status: string; error: string | null }>('/messaging/test', b) }),
  }
}

export const ATTACHMENT_MAX_BYTES = 2 * 1024 * 1024

export function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(new Error('Could not read the file'))
    r.readAsDataURL(file)
  })
}

export async function uploadAttachment(file: File): Promise<AttachmentMeta> {
  if (file.size > ATTACHMENT_MAX_BYTES) throw new Error(`${file.name} is larger than 2 MB`)
  return api.post<AttachmentMeta>('/attachments', { name: file.name.slice(0, 160), dataUrl: await readAsDataUrl(file) })
}

/** Opens an attachment in a new tab (it needs the sign-in, so it is fetched first). */
export async function openAttachment(a: AttachmentMeta) {
  const win = window.open('', '_blank')
  const blob = await requestBlob(`/attachments/${a.id}`)
  if (!blob) {
    win?.close()
    throw new Error('The file was not found')
  }
  const url = URL.createObjectURL(blob)
  if (win) win.location.href = url
  else window.location.href = url
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export const PLACEHOLDERS = [
  { key: '{name}', label: 'Name' },
  { key: '{class}', label: 'Class' },
  { key: '{father}', label: "Father's name" },
  { key: '{school}', label: 'School' },
] as const
