import { admissionScreens, studentScreens } from './admissions'
import { academicScreens, designScreens, examScreens } from './academics'
import {
  accessScreens,
  biometricScreens,
  communicationScreens,
  hrScreens,
  receptionScreens,
  schoolScreens,
} from './administration'
import { feeScreens, ledgerScreens, transportScreens } from './finance'
import { classScreens, paymentScreens, ticketScreens, websiteScreens } from './tools'
import type { ScreenRegistry } from './types'

/** Every config-driven screen, keyed by its route. */
export const screens: ScreenRegistry = {
  ...ticketScreens,
  ...admissionScreens,
  ...studentScreens,
  ...transportScreens,
  ...feeScreens,
  ...ledgerScreens,
  ...academicScreens,
  ...examScreens,
  ...designScreens,
  ...receptionScreens,
  ...hrScreens,
  ...communicationScreens,
  ...schoolScreens,
  ...classScreens,
  ...accessScreens,
  ...biometricScreens,
  ...websiteScreens,
  ...paymentScreens,
}

export const screenRoutes = Object.keys(screens)
