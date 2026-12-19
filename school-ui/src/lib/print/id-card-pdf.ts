'use client'

/**
 * Turns the ID cards on screen into files: an A4 PDF at real card size (for printing anywhere)
 * or one PNG (for sending a single card). Runs in the browser; nothing is uploaded.
 */
import { getFontEmbedCSS, toPng } from 'html-to-image'

const A4 = { w: 210, h: 297 }
const MARGIN = 7
const GAP = 3
/** 300 dpi: what a print shop expects. 1 CSS mm = 96 / 25.4 px. */
const PIXEL_RATIO = 300 / 96

export interface PdfProgress {
  done: number
  total: number
}

function grid(w: number, h: number) {
  const cols = Math.max(1, Math.floor((A4.w - 2 * MARGIN + GAP) / (w + GAP)))
  const rows = Math.max(1, Math.floor((A4.h - 2 * MARGIN + GAP) / (h + GAP)))
  const left = (A4.w - (cols * w + (cols - 1) * GAP)) / 2
  return { cols, rows, left, perPage: cols * rows }
}

/** Size in mm of a card element as laid out (cards are sized in mm). */
function sizeMm(el: HTMLElement) {
  const r = el.getBoundingClientRect()
  const mm = 96 / 25.4
  return { w: Math.round((r.width / mm) * 10) / 10, h: Math.round((r.height / mm) * 10) / 10 }
}

async function snapshot(el: HTMLElement, fontEmbedCSS: string) {
  return toPng(el, { pixelRatio: PIXEL_RATIO, cacheBust: false, fontEmbedCSS, backgroundColor: '#ffffff' })
}

/** Lays the cards on A4 pages with cut gaps and saves the PDF. */
export async function downloadCardsPdf(cards: HTMLElement[], filename: string, onProgress?: (p: PdfProgress) => void) {
  if (!cards.length) return
  const { jsPDF } = await import('jspdf')
  const { w, h } = sizeMm(cards[0])
  const { cols, left, perPage } = grid(w, h)
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true })
  const fontEmbedCSS = await getFontEmbedCSS(cards[0])
  for (let i = 0; i < cards.length; i++) {
    const slot = i % perPage
    if (i > 0 && slot === 0) pdf.addPage()
    const x = left + (slot % cols) * (w + GAP)
    const y = MARGIN + Math.floor(slot / cols) * (h + GAP)
    const png = await snapshot(cards[i], fontEmbedCSS)
    pdf.addImage(png, 'PNG', x, y, w, h, undefined, 'FAST')
    // Light cut marks around each card.
    pdf.setDrawColor(200)
    pdf.setLineWidth(0.1)
    pdf.rect(x, y, w, h)
    onProgress?.({ done: i + 1, total: cards.length })
  }
  pdf.save(filename)
}

/** One card as a PNG image at 300 dpi. */
export async function downloadCardPng(card: HTMLElement, filename: string) {
  const png = await snapshot(card, await getFontEmbedCSS(card))
  const a = document.createElement('a')
  a.href = png
  a.download = filename
  a.click()
}

/** "id-cards-5th-ALL-A-2026-12-16.pdf" */
export function fileName(base: string, ext: 'pdf' | 'png') {
  const safe = base.replace(/[^A-Za-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
  return `${safe}-${new Date().toISOString().slice(0, 10)}.${ext}`
}
