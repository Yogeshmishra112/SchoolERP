'use client'

import { School } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { PhotoEditor } from '@/components/shared/photo-editor'
import { api } from '@/lib/api/client'
import { useApiScope } from '@/lib/api/scope'
import { schoolLogoKey, useSchoolLogo } from '@/lib/api/school-logo'

/** The copy kept only in this browser before logos were saved on the server; cleared once one is saved. */
const OLD_DEVICE_KEY = 'schoolerp.demo.schoolLogo'

/** The school's logo, set like a WhatsApp profile photo (photo-editor.tsx). Used in Settings › School Profile. */
export function SchoolLogoEditor({ schoolName, canEdit = true }: { schoolName?: string; canEdit?: boolean }) {
  const qc = useQueryClient()
  const { scope } = useApiScope()
  const logo = useSchoolLogo()
  const refresh = () => {
    localStorage.removeItem(OLD_DEVICE_KEY)
    return qc.invalidateQueries({ queryKey: schoolLogoKey(scope) })
  }
  return (
    <div className="flex flex-wrap items-center gap-5">
      <PhotoEditor
        src={logo.data}
        loading={logo.isLoading}
        canEdit={canEdit}
        noun="school logo"
        title={schoolName}
        fit="contain"
        className="size-28"
        fallback={
          <span className="flex size-full items-center justify-center text-muted-foreground">
            <School className="size-10" />
          </span>
        }
        onSave={async (dataUrl) => {
          await api.put('/school/images/logo', { dataUrl })
          await refresh()
        }}
        onRemove={async () => {
          await api.delete('/school/images/logo')
          await refresh()
        }}
        removeNote="Prints, the sidebar and the parent app go back to showing no logo. You can add one again any time."
      />
      <p className="max-w-sm text-sm text-muted-foreground">
        {canEdit ? 'Tap the picture to view, change or remove it. Any photo works: you choose the part to keep.' : 'Tap the picture to see it full size.'}
      </p>
    </div>
  )
}
