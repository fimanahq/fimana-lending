import { NextRequest, NextResponse } from 'next/server'
import { buildPathWithQuery } from '@/lib/request-query'
import { authorizedBackendRequest, backendErrorResponse } from '@/lib/server/backend'
import type { TreasuryCutoffForecast } from '@/lib/types/forecast'

export async function GET(request: NextRequest) {
  try {
    const path = buildPathWithQuery('/loans/treasury-cutoff-forecast', request.nextUrl.searchParams.toString())
    return NextResponse.json(await authorizedBackendRequest<TreasuryCutoffForecast>(path))
  } catch (error) {
    return backendErrorResponse(error, 'Unable to load forecast')
  }
}
