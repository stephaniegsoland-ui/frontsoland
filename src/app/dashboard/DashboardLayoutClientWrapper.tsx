"use client"

import type React from "react"
import type { ComponentProps } from "react"
import { DashboardLayoutClient } from "./DashboardLayoutClient"

export default function DashboardLayoutClientWrapper(
  props: ComponentProps<typeof DashboardLayoutClient>,
) {
  return <DashboardLayoutClient {...props} />
}
