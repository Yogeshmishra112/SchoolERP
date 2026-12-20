'use client'

import { useEffect, useRef, useState } from 'react'
import { Minus, Plus, RotateCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const VIEW = 288 // the crop square on screen, px
const MAX_ZOOM = 4

type Props = {
  /** The chosen file, as an object URL or data URL. */
  src: string
  title?: string
  /** Size of the saved square image, px. */
  outputSize?: number
  /** Largest saved size, bytes: a PNG over it is saved as JPEG instead. */
  maxBytes?: number
  saving?: boolean
  onCancel: () => void
  onDone: (dataUrl: string) => void
}

/**
 * Pick the part of a photo to keep, like setting a WhatsApp profile photo: drag to move, slider or wheel to zoom,
 * rotate in quarter turns. The round guide shows how it looks in a circle; the whole square is saved.
 */
export function ImageCropDialog({ src, title = 'Adjust photo', outputSize = 512, maxBytes = 500 * 1024, saving, onCancel, onDone }: Props) {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [zoom, setZoom] = useState(1)
  const [rotate, setRotate] = useState(0) // quarter turns
  const [pos, setPos] = useState({ x: 0, y: 0 }) // image centre offset from the square's centre, screen px
  const drag = useRef<{ id: number; x: number; y: number; ox: number; oy: number } | null>(null)

  useEffect(() => {
    const i = new Image()
    i.onload = () => {
      setImg(i)
      setZoom(1)
      setRotate(0)
      setPos({ x: 0, y: 0 })
    }
    i.src = src
  }, [src])

  // At zoom 1 the image just covers the square (its short side fills it).
  const turned = rotate % 2 === 1
  const w = img ? (turned ? img.naturalHeight : img.naturalWidth) : 1
  const h = img ? (turned ? img.naturalWidth : img.naturalHeight) : 1
  const base = VIEW / Math.min(w, h)
  const scale = base * zoom
  const shownW = w * scale
  const shownH = h * scale

  /** Keeps the square covered: the image can't be moved past its own edge. */
  const clamp = (p: { x: number; y: number }, sw = shownW, sh = shownH) => ({
    x: Math.max(-(sw - VIEW) / 2, Math.min((sw - VIEW) / 2, p.x)),
    y: Math.max(-(sh - VIEW) / 2, Math.min((sh - VIEW) / 2, p.y)),
  })

  const setZoomKept = (z: number) => {
    const next = Math.max(1, Math.min(MAX_ZOOM, z))
    setZoom(next)
    setPos((p) => clamp({ x: (p.x * next) / zoom, y: (p.y * next) / zoom }, w * base * next, h * base * next))
  }

  function save() {
    if (!img) return
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = outputSize
    const ctx = canvas.getContext('2d')!
    const k = outputSize / VIEW
    ctx.imageSmoothingQuality = 'high'
    ctx.translate(outputSize / 2 + pos.x * k, outputSize / 2 + pos.y * k)
    ctx.rotate((rotate * Math.PI) / 2)
    const dw = img.naturalWidth * scale * k
    const dh = img.naturalHeight * scale * k
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh)
    let out = canvas.toDataURL('image/png')
    if (out.length * 0.75 > maxBytes) {
      // A photo saves far smaller as JPEG; fill the see-through parts white first.
      const flat = document.createElement('canvas')
      flat.width = flat.height = outputSize
      const f = flat.getContext('2d')!
      f.fillStyle = '#FFFFFF'
      f.fillRect(0, 0, outputSize, outputSize)
      f.drawImage(canvas, 0, 0)
      for (const q of [0.92, 0.85, 0.75, 0.6]) {
        out = flat.toDataURL('image/jpeg', q)
        if (out.length * 0.75 <= maxBytes) break
      }
    }
    onDone(out)
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onCancel()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Drag to move it. Zoom with the slider or the mouse wheel.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col items-center gap-4">
          <div
            className="relative cursor-grab touch-none overflow-hidden rounded-xl bg-[repeating-conic-gradient(#e5e7eb_0_25%,#fff_0_50%)] bg-[length:16px_16px] select-none active:cursor-grabbing"
            style={{ width: VIEW, height: VIEW }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, ox: pos.x, oy: pos.y }
            }}
            onPointerMove={(e) => {
              const d = drag.current
              if (!d || d.id !== e.pointerId) return
              setPos(clamp({ x: d.ox + e.clientX - d.x, y: d.oy + e.clientY - d.y }))
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
            onWheel={(e) => setZoomKept(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))}
          >
            {img ? (
              // eslint-disable-next-line @next/next/no-img-element -- local preview of the chosen file
              <img
                src={src}
                alt=""
                draggable={false}
                className="pointer-events-none absolute top-1/2 left-1/2 max-w-none"
                style={{
                  width: img.naturalWidth * scale,
                  height: img.naturalHeight * scale,
                  transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px)) rotate(${rotate * 90}deg)`,
                }}
              />
            ) : null}
            {/* The round guide, as WhatsApp shows it: outside the circle is dimmed. */}
            <div className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_rgba(0,0,0,0.45)] ring-2 ring-white/90" />
          </div>
          <div className="flex w-full max-w-72 items-center gap-2">
            <Button type="button" size="icon-sm" variant="ghost" aria-label="Zoom out" onClick={() => setZoomKept(zoom / 1.2)}>
              <Minus />
            </Button>
            <input
              type="range"
              aria-label="Zoom"
              min={1}
              max={MAX_ZOOM}
              step={0.01}
              value={zoom}
              onChange={(e) => setZoomKept(Number(e.target.value))}
              className="h-1.5 flex-1 cursor-pointer accent-primary"
            />
            <Button type="button" size="icon-sm" variant="ghost" aria-label="Zoom in" onClick={() => setZoomKept(zoom * 1.2)}>
              <Plus />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label="Rotate"
              onClick={() => {
                setRotate((r) => (r + 1) % 4)
                setPos({ x: 0, y: 0 })
              }}
            >
              <RotateCw />
            </Button>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={saving} onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" disabled={!img || saving} onClick={save}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
